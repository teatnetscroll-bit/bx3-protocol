//! BEEXTREE - escrow nativo su Solana (versione 2)
//!
//! Istruzioni (primo byte dei dati):
//!   0 = init_escrow(net_amount u64 LE)   blocca importo netto + fee del protocollo
//!   1 = release_tokens                    paga il venditore (+ fee al protocollo)
//!   2 = cancel_escrow                     rimborso entro la finestra di verifica
//!
//! Layout dello stato (113 byte, invariato rispetto alla v1):
//!   [0] flag=1 | [1..33] payer | [33..65] recipient | [65..97] mint
//!   [97..105] importo netto u64 LE | [105..113] unlock_timestamp i64 LE
//!
//! Il vault di ogni escrow è SEMPRE l'ATA (Associated Token Account) del PDA per il mint salvato:
//! non si può passare un vault diverso.
//!
//! Errori personalizzati:
//!   1 = rilascio troppo presto (solo l'acquirente prima dei 15 minuti)
//!   2 = finestra di rimborso scaduta
//!   3 = token non ammesso (solo EURC / USDC)
//!   4 = vault non valido
//!   5 = importo netto sotto il minimo
//!   6 = saldo del vault insufficiente
//!   100..103 = overflow aritmetici

use solana_program::{
    account_info::{next_account_info, AccountInfo},
    entrypoint,
    entrypoint::ProgramResult,
    msg,
    program::{invoke, invoke_signed},
    program_error::ProgramError,
    program_pack::Pack,
    pubkey::Pubkey,
    sysvar::{clock::Clock, Sysvar},
};
use spl_token::state::Account as TokenAccount;
use std::str::FromStr;

entrypoint!(process_instruction);

// ============================================================================
// CONFIGURAZIONE  (controlla questi valori PRIMA di ogni pubblicazione)
// ============================================================================

/// false = devnet (USDC di test), true = MAINNET. CAMBIA A true SOLO per la pubblicazione su mainnet.
const MAINNET: bool = false;

const PROTOCOL_FEE_WALLET: &str = "GsgEoi88RCwViWuWzny7j5DCNLsPv5qwAVroeBKHb2aG";
/// 0.01 EURC / USDC (6 decimali)
const PROTOCOL_FEE_AMOUNT: u64 = 10_000;
/// Se true, in caso di rimborso la fee resta al protocollo (scoraggia blocca-e-annulla gratis).
/// Se false, il rimborso restituisce anche la fee.
const CANCEL_KEEPS_FEE: bool = true;
/// Importo netto minimo: 0.10
const MIN_NET_AMOUNT: u64 = 100_000;

const ESCROW_DURATION_SECONDS: i64 = 900; // 15 minuti di blocco escrow
const CANCEL_WINDOW_SECONDS: i64 = 90; // 60s verifica + 30s tolleranza firma wallet
const ESCROW_STATE_SPACE: usize = 113;

/// Token ammessi
const MINT_EURC: &str = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr";
const MINT_USDC_MAINNET: &str = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const MINT_USDC_DEVNET: &str = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

const ATA_PROGRAM_ID: &str = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";

// ============================================================================
// FUNZIONI DI SUPPORTO
// ============================================================================

fn parse_pubkey(s: &str) -> Result<Pubkey, ProgramError> {
    Pubkey::from_str(s).map_err(|_| ProgramError::InvalidArgument)
}

/// Solo EURC e USDC (quello giusto per la rete).
fn is_allowed_mint(mint: &Pubkey) -> Result<bool, ProgramError> {
    let usdc = if MAINNET { MINT_USDC_MAINNET } else { MINT_USDC_DEVNET };
    let eurc_key = parse_pubkey(MINT_EURC)?;
    let usdc_key = parse_pubkey(usdc)?;
    Ok(*mint == eurc_key || *mint == usdc_key)
}

/// Il vault dell'escrow è l'ATA del PDA per quel mint.
fn expected_vault(pda: &Pubkey, mint: &Pubkey) -> Result<Pubkey, ProgramError> {
    let ata_program = parse_pubkey(ATA_PROGRAM_ID)?;
    let token_program = spl_token::id();
    let (ata, _) = Pubkey::find_program_address(
        &[pda.as_ref(), token_program.as_ref(), mint.as_ref()],
        &ata_program,
    );
    Ok(ata)
}

fn vault_balance(vault: &AccountInfo) -> Result<u64, ProgramError> {
    let data = TokenAccount::unpack(&vault.try_borrow_data()?)?;
    Ok(data.amount)
}

fn transfer_from_vault<'a>(
    token_program: &AccountInfo<'a>,
    vault: &AccountInfo<'a>,
    dest: &AccountInfo<'a>,
    pda_info: &AccountInfo<'a>,
    pda: &Pubkey,
    amount: u64,
    signer_seeds: &[&[u8]],
) -> ProgramResult {
    if amount == 0 {
        return Ok(());
    }
    let ix = spl_token::instruction::transfer(
        token_program.key,
        vault.key,
        dest.key,
        pda,
        &[],
        amount,
    )?;
    invoke_signed(
        &ix,
        &[
            vault.clone(),
            dest.clone(),
            pda_info.clone(),
            token_program.clone(),
        ],
        &[signer_seeds],
    )
}

fn close_vault_and_state<'a>(
    token_program: &AccountInfo<'a>,
    vault: &AccountInfo<'a>,
    payer: &AccountInfo<'a>,
    pda_info: &AccountInfo<'a>,
    pda: &Pubkey,
    state: &AccountInfo<'a>,
    signer_seeds: &[&[u8]],
) -> ProgramResult {
    // Il vault è ora a saldo zero: lo chiudiamo e restituiamo la rent all'acquirente.
    let close_vault_ix = spl_token::instruction::close_account(
        token_program.key,
        vault.key,
        payer.key,
        pda,
        &[],
    )?;
    invoke_signed(
        &close_vault_ix,
        &[
            vault.clone(),
            payer.clone(),
            pda_info.clone(),
            token_program.clone(),
        ],
        &[signer_seeds],
    )?;

    // Chiude lo stato: lamports all'acquirente e dati azzerati.
    let escrow_lamports = state.lamports();
    **state.lamports.borrow_mut() = 0;
    let new_payer_lamports = payer
        .lamports()
        .checked_add(escrow_lamports)
        .ok_or(ProgramError::Custom(101))?;
    **payer.lamports.borrow_mut() = new_payer_lamports;
    state.try_borrow_mut_data()?.fill(0);
    Ok(())
}

// ============================================================================
// ENTRYPOINT
// ============================================================================

pub fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    instruction_data: &[u8],
) -> ProgramResult {
    if instruction_data.is_empty() {
        return Err(ProgramError::InvalidInstructionData);
    }

    match instruction_data[0] {
        0 => {
            if instruction_data.len() < 9 {
                return Err(ProgramError::InvalidInstructionData);
            }
            let net_amount = u64::from_le_bytes(
                instruction_data[1..9]
                    .try_into()
                    .map_err(|_| ProgramError::InvalidInstructionData)?,
            );
            init_escrow(program_id, accounts, net_amount)
        }
        1 => release_tokens(program_id, accounts),
        2 => cancel_escrow(program_id, accounts),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

// ============================================================================
// 0 - INIT ESCROW
// Account: [payer (signer), payer_token, recipient, escrow_state, escrow_vault (ATA del PDA), token_program]
// ============================================================================

fn init_escrow(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    net_amount: u64,
) -> ProgramResult {
    let account_info_iter = &mut accounts.iter();

    let payer_info = next_account_info(account_info_iter)?;
    let payer_token_info = next_account_info(account_info_iter)?;
    let recipient_info = next_account_info(account_info_iter)?;
    let escrow_state_info = next_account_info(account_info_iter)?;
    let escrow_vault_info = next_account_info(account_info_iter)?;
    let token_program_info = next_account_info(account_info_iter)?;

    if !payer_info.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if escrow_state_info.owner != program_id {
        return Err(ProgramError::IncorrectProgramId);
    }
    if !escrow_state_info.is_writable {
        return Err(ProgramError::InvalidAccountData);
    }
    if *token_program_info.key != spl_token::id() {
        return Err(ProgramError::IncorrectProgramId);
    }
    if escrow_vault_info.owner != token_program_info.key {
        return Err(ProgramError::IllegalOwner);
    }
    if net_amount < MIN_NET_AMOUNT {
        return Err(ProgramError::Custom(5));
    }

    let (expected_pda, _) =
        Pubkey::find_program_address(&[b"beextree", escrow_state_info.key.as_ref()], program_id);

    // Il vault deve appartenere al PDA, essere in un mint ammesso ed essere ESATTAMENTE l'ATA del PDA.
    let vault_token_data = TokenAccount::unpack(&escrow_vault_info.try_borrow_data()?)?;
    if vault_token_data.owner != expected_pda {
        return Err(ProgramError::IllegalOwner);
    }
    let mint_pubkey = vault_token_data.mint;
    if !is_allowed_mint(&mint_pubkey)? {
        msg!("Beextree: token non ammesso (solo EURC / USDC).");
        return Err(ProgramError::Custom(3));
    }
    if *escrow_vault_info.key != expected_vault(&expected_pda, &mint_pubkey)? {
        return Err(ProgramError::Custom(4));
    }

    let total_to_lock = net_amount
        .checked_add(PROTOCOL_FEE_AMOUNT)
        .ok_or(ProgramError::Custom(100))?;

    let mut state_data = escrow_state_info.try_borrow_mut_data()?;
    if state_data.len() < ESCROW_STATE_SPACE || state_data[0] != 0 {
        return Err(ProgramError::AccountAlreadyInitialized);
    }

    let transfer_ix = spl_token::instruction::transfer(
        token_program_info.key,
        payer_token_info.key,
        escrow_vault_info.key,
        payer_info.key,
        &[],
        total_to_lock,
    )?;
    invoke(
        &transfer_ix,
        &[
            payer_token_info.clone(),
            escrow_vault_info.clone(),
            payer_info.clone(),
            token_program_info.clone(),
        ],
    )?;

    let clock = Clock::get()?;
    let unlock_timestamp = clock
        .unix_timestamp
        .checked_add(ESCROW_DURATION_SECONDS)
        .ok_or(ProgramError::Custom(104))?;

    state_data[0] = 1;
    state_data[1..33].copy_from_slice(payer_info.key.as_ref());
    state_data[33..65].copy_from_slice(recipient_info.key.as_ref());
    state_data[65..97].copy_from_slice(mint_pubkey.as_ref());
    state_data[97..105].copy_from_slice(&net_amount.to_le_bytes());
    state_data[105..113].copy_from_slice(&unlock_timestamp.to_le_bytes());

    msg!("Beextree: Token vincolati con successo.");
    Ok(())
}

// ============================================================================
// 1 - RELEASE
// Account: [caller (signer), payer, escrow_state, escrow_vault, recipient_token, protocol_token, pda_authority, token_program]
// L'acquirente può rilasciare subito; chiunque altro (venditore compreso) dopo i 15 minuti.
// Eventuali token "regalati" al vault vengono girati al venditore (così il vault si può sempre chiudere).
// ============================================================================

fn release_tokens(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let account_info_iter = &mut accounts.iter();

    let caller_info = next_account_info(account_info_iter)?;
    let payer_info = next_account_info(account_info_iter)?;
    let escrow_state_info = next_account_info(account_info_iter)?;
    let escrow_vault_info = next_account_info(account_info_iter)?;
    let recipient_token_info = next_account_info(account_info_iter)?;
    let protocol_token_info = next_account_info(account_info_iter)?;
    let pda_authority_info = next_account_info(account_info_iter)?;
    let token_program_info = next_account_info(account_info_iter)?;

    if !caller_info.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if escrow_state_info.owner != program_id {
        return Err(ProgramError::IncorrectProgramId);
    }
    if *token_program_info.key != spl_token::id() {
        return Err(ProgramError::IncorrectProgramId);
    }
    if escrow_vault_info.owner != token_program_info.key {
        return Err(ProgramError::IllegalOwner);
    }

    let (saved_payer, saved_recipient, saved_mint, net_amount, unlock_timestamp) = {
        let state_data = escrow_state_info.try_borrow_data()?;
        if state_data.len() < ESCROW_STATE_SPACE || state_data[0] != 1 {
            return Err(ProgramError::UninitializedAccount);
        }
        let payer = Pubkey::new_from_array(state_data[1..33].try_into().unwrap());
        let recipient = Pubkey::new_from_array(state_data[33..65].try_into().unwrap());
        let mint = Pubkey::new_from_array(state_data[65..97].try_into().unwrap());
        let amount = u64::from_le_bytes(state_data[97..105].try_into().unwrap());
        let unlock = i64::from_le_bytes(state_data[105..113].try_into().unwrap());
        (payer, recipient, mint, amount, unlock)
    };

    if *payer_info.key != saved_payer {
        return Err(ProgramError::InvalidAccountData);
    }

    let clock = Clock::get()?;
    if *caller_info.key != saved_payer && clock.unix_timestamp < unlock_timestamp {
        return Err(ProgramError::Custom(1));
    }

    let (pda, bump_seed) =
        Pubkey::find_program_address(&[b"beextree", escrow_state_info.key.as_ref()], program_id);
    if pda != *pda_authority_info.key {
        return Err(ProgramError::InvalidSeeds);
    }
    if *escrow_vault_info.key != expected_vault(&pda, &saved_mint)? {
        return Err(ProgramError::Custom(4));
    }

    let recipient_token_data = TokenAccount::unpack(&recipient_token_info.try_borrow_data()?)?;
    let protocol_token_data = TokenAccount::unpack(&protocol_token_info.try_borrow_data()?)?;
    let expected_protocol_wallet = parse_pubkey(PROTOCOL_FEE_WALLET)?;

    if recipient_token_data.owner != saved_recipient || recipient_token_data.mint != saved_mint {
        return Err(ProgramError::InvalidAccountData);
    }
    if protocol_token_data.owner != expected_protocol_wallet
        || protocol_token_data.mint != saved_mint
    {
        return Err(ProgramError::InvalidAccountData);
    }

    let vault_amount = vault_balance(escrow_vault_info)?;
    let required = net_amount
        .checked_add(PROTOCOL_FEE_AMOUNT)
        .ok_or(ProgramError::Custom(102))?;
    if vault_amount < required {
        return Err(ProgramError::Custom(6));
    }
    // Al venditore: tutto il vault tranne la fee (importo netto + eventuale surplus donato).
    let to_recipient = vault_amount - PROTOCOL_FEE_AMOUNT;

    let signer_seeds: &[&[u8]] = &[b"beextree", escrow_state_info.key.as_ref(), &[bump_seed]];

    transfer_from_vault(
        token_program_info,
        escrow_vault_info,
        recipient_token_info,
        pda_authority_info,
        &pda,
        to_recipient,
        signer_seeds,
    )?;
    transfer_from_vault(
        token_program_info,
        escrow_vault_info,
        protocol_token_info,
        pda_authority_info,
        &pda,
        PROTOCOL_FEE_AMOUNT,
        signer_seeds,
    )?;
    close_vault_and_state(
        token_program_info,
        escrow_vault_info,
        payer_info,
        pda_authority_info,
        &pda,
        escrow_state_info,
        signer_seeds,
    )?;

    msg!("Beextree: Rilasciato con successo.");
    Ok(())
}

// ============================================================================
// 2 - CANCEL
// Account: [payer (signer), escrow_state, escrow_vault, payer_token, pda_authority, token_program, protocol_token]
// Solo l'acquirente, entro CANCEL_WINDOW_SECONDS dalla creazione.
// ============================================================================

fn cancel_escrow(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let account_info_iter = &mut accounts.iter();

    let payer_info = next_account_info(account_info_iter)?;
    let escrow_state_info = next_account_info(account_info_iter)?;
    let escrow_vault_info = next_account_info(account_info_iter)?;
    let payer_token_info = next_account_info(account_info_iter)?;
    let pda_authority_info = next_account_info(account_info_iter)?;
    let token_program_info = next_account_info(account_info_iter)?;
    let protocol_token_info = next_account_info(account_info_iter)?;

    if !payer_info.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if escrow_state_info.owner != program_id {
        return Err(ProgramError::IncorrectProgramId);
    }
    if *token_program_info.key != spl_token::id() {
        return Err(ProgramError::IncorrectProgramId);
    }
    if escrow_vault_info.owner != token_program_info.key {
        return Err(ProgramError::IllegalOwner);
    }

    let (saved_payer, saved_mint, net_amount, unlock_timestamp) = {
        let state_data = escrow_state_info.try_borrow_data()?;
        if state_data.len() < ESCROW_STATE_SPACE || state_data[0] != 1 {
            return Err(ProgramError::UninitializedAccount);
        }
        let payer = Pubkey::new_from_array(state_data[1..33].try_into().unwrap());
        let mint = Pubkey::new_from_array(state_data[65..97].try_into().unwrap());
        let amount = u64::from_le_bytes(state_data[97..105].try_into().unwrap());
        let unlock = i64::from_le_bytes(state_data[105..113].try_into().unwrap());
        (payer, mint, amount, unlock)
    };

    if *payer_info.key != saved_payer {
        return Err(ProgramError::IllegalOwner);
    }

    let created_at = unlock_timestamp - ESCROW_DURATION_SECONDS;
    let cancel_deadline = created_at + CANCEL_WINDOW_SECONDS;
    let clock = Clock::get()?;
    if clock.unix_timestamp > cancel_deadline {
        msg!("Beextree: Finestra di verifica scaduta. Rimborso disabilitato.");
        return Err(ProgramError::Custom(2));
    }

    let (pda, bump_seed) =
        Pubkey::find_program_address(&[b"beextree", escrow_state_info.key.as_ref()], program_id);
    if pda != *pda_authority_info.key {
        return Err(ProgramError::InvalidSeeds);
    }
    if *escrow_vault_info.key != expected_vault(&pda, &saved_mint)? {
        return Err(ProgramError::Custom(4));
    }

    let payer_token_data = TokenAccount::unpack(&payer_token_info.try_borrow_data()?)?;
    let protocol_token_data = TokenAccount::unpack(&protocol_token_info.try_borrow_data()?)?;
    let expected_protocol_wallet = parse_pubkey(PROTOCOL_FEE_WALLET)?;

    if payer_token_data.owner != saved_payer || payer_token_data.mint != saved_mint {
        return Err(ProgramError::InvalidAccountData);
    }
    if protocol_token_data.owner != expected_protocol_wallet
        || protocol_token_data.mint != saved_mint
    {
        return Err(ProgramError::InvalidAccountData);
    }

    let vault_amount = vault_balance(escrow_vault_info)?;
    let required = net_amount
        .checked_add(PROTOCOL_FEE_AMOUNT)
        .ok_or(ProgramError::Custom(103))?;
    if vault_amount < required {
        return Err(ProgramError::Custom(6));
    }

    let signer_seeds: &[&[u8]] = &[b"beextree", escrow_state_info.key.as_ref(), &[bump_seed]];

    if CANCEL_KEEPS_FEE {
        // All'acquirente: tutto tranne la fee. Alla fee wallet: la fee.
        transfer_from_vault(
            token_program_info,
            escrow_vault_info,
            payer_token_info,
            pda_authority_info,
            &pda,
            vault_amount - PROTOCOL_FEE_AMOUNT,
            signer_seeds,
        )?;
        transfer_from_vault(
            token_program_info,
            escrow_vault_info,
            protocol_token_info,
            pda_authority_info,
            &pda,
            PROTOCOL_FEE_AMOUNT,
            signer_seeds,
        )?;
    } else {
        transfer_from_vault(
            token_program_info,
            escrow_vault_info,
            payer_token_info,
            pda_authority_info,
            &pda,
            vault_amount,
            signer_seeds,
        )?;
    }

    close_vault_and_state(
        token_program_info,
        escrow_vault_info,
        payer_info,
        pda_authority_info,
        &pda,
        escrow_state_info,
        signer_seeds,
    )?;

    msg!("Beextree: Annullato con successo.");
    Ok(())
}
