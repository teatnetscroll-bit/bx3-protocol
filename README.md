# BEEXTREE (B*3) 🐝

**Sell digital files with a link. The buyer pays, the file unlocks — nobody has to trust the other side.**
**Vendi file digitali con un link. Il compratore paga, il file si sblocca: nessuno deve fidarsi dell'altro.**

🌐 [bx3.space](https://www.bx3.space) · 🤖 [@BeextreeBot](https://t.me/BeextreeBot) · 📣 [t.me/beextree](https://t.me/beextree)

> ✅ **Status:** live on Solana **mainnet** (real EURC / USDC payments).

---

## How it works

1. **The seller creates a link** at bx3.space: file (Google Drive), price in **EURC or USDC**, description, preview.
   Before the link is created the seller accepts the terms and signs a free message with their wallet.
2. **The buyer opens the link and pays with Phantom.** The money goes into an **escrow smart contract on Solana**,
   not to BEEXTREE.
3. **The file unlocks** only after the payment is verified on-chain.
4. **The buyer can cancel within 90 seconds** (refund minus the protocol fee). After that the seller is paid when
   the buyer confirms, or automatically after **15 minutes**.
5. Protocol fee: **0.01** per trade.

BEEXTREE never holds the funds: the rules live in the contract and nobody can change them mid-trade.

## Come funziona (IT)

1. **Il venditore crea un link** su bx3.space: file (Google Drive), prezzo in **EURC o USDC**, descrizione, anteprima.
   Prima di creare il link accetta le condizioni e firma gratis un messaggio col wallet.
2. **Il compratore apre il link e paga con Phantom.** I soldi vanno in uno **smart contract di garanzia su Solana**,
   non a BEEXTREE.
3. **Il file si sblocca** solo dopo che il pagamento è verificato sulla blockchain.
4. **Il compratore può annullare entro 90 secondi** (rimborso meno la commissione). Poi il venditore incassa quando il
   compratore conferma, o automaticamente dopo **15 minuti**.
5. Commissione del protocollo: **0,01** a scambio.

## On-chain

| | |
|---|---|
| Network | Solana mainnet |
| Program ID | `8inswnMZZe8GRJqyaqtS7m85A2SnE6cKWiVoM7p7atHz` |
| Accepted tokens | EURC, USDC (SPL Token, 6 decimals) |
| Protocol fee wallet | `GsgEoi88RCwViWuWzny7j5DCNLsPv5qwAVroeBKHb2aG` |

The same Program ID is also deployed on devnet for testing.

## Repository

| Folder | What it is |
|---|---|
| [`contract/`](contract) | The escrow smart contract (native Rust, Solana). |
| [`site/`](site) | The website and its serverless functions (Vercel): link creation, payment checks, file delivery, short links, terms register. |
| [`telegram-bot/`](telegram-bot) | [@BeextreeBot](https://t.me/BeextreeBot): explains BEEXTREE and posts in the channel. |

No secrets are stored in this repository: keys and passwords live only in the hosting provider's protected settings.

The pages load no third-party scripts or fonts: the Tailwind CSS file ([`site/assets/tw-v32.css`](site/assets/tw-v32.css)), the fonts
([`site/assets/fonts/`](site/assets/fonts), SIL Open Font License) and `@solana/web3.js` 1.95.3 (taken from npm when the site is built,
checked against fixed hashes) are served from bx3.space itself.

## Security

Found a vulnerability? **Please do not open a public issue.** Report it privately through GitHub:
**Security → Report a vulnerability** on this repository. See [SECURITY.md](SECURITY.md).

## License

Source available for **reading, auditing and verification only**. See [LICENSE](LICENSE).
