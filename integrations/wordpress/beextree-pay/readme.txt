=== BEEXTREE – Pay with BEEXTREE ===
Contributors: beextree
Tags: payments, digital downloads, woocommerce, usdc, solana
Requires at least: 6.0
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Add the “Pay with BEEXTREE” button to your digital products: protected payment in USDC or EURC on Solana, and the file reaches the buyer automatically.

== Description ==

BEEXTREE (https://www.bx3.space) is a payment link for digital files. The buyer locks the price in a smart contract on Solana, checks the file for 60 seconds and then receives it. If the file is wrong, they cancel and get the price back (the 0.01 fee is not refunded). You do not send anything: the file is delivered by the BEEXTREE payment page.

This plugin puts the BEEXTREE button on your site:

* **WooCommerce**: a BEEXTREE tab in every product. Paste the link and the button appears on the product page, under “Add to cart”. Works with classic themes and block themes.
* **Only BEEXTREE** (optional): on products with a link, “Add to cart” is hidden and the buyer pays only with the button.
* **Any page or post**: the `[beextree link="https://www.bx3.space/p/…"]` shortcode.
* Button in 10 languages (automatic from the language of your site), black or white, with an optional short note.

The plugin does not handle money, wallets or files. It loads no scripts, sets no cookies and does not track visitors. It contacts bx3.space only when you save a product with a short link, to swap it for the permanent long link.

= What the shop needs =

1. A Phantom wallet, to create the links and receive the payments.
2. One BEEXTREE link per product, created at https://www.bx3.space with “No expiry” as validity. The same link can be paid by all your customers: every payment has its own escrow.
3. The file of the product on Google Drive (up to 50 MB, shared as “Anyone with the link”).

= What the buyer needs =

Phantom, plus USDC or EURC for the price and a little SOL for the network fees. The payment page opens on bx3.space in a new tab.

= Good to know =

BEEXTREE is software: it is not the seller and it is not a party to the sale. Whoever creates the link is responsible for what they sell. Full terms: https://www.bx3.space/legal/

== Installation ==

1. In WordPress, go to Plugins → Add New Plugin → Upload Plugin.
2. Choose the file beextree-pay-1.0.0.zip and click Install Now, then Activate.
3. Optional: Settings → BEEXTREE for language, colour and “Only BEEXTREE”.
4. Open a product, go to the BEEXTREE tab, paste the link and update the product.

== Frequently Asked Questions ==

= Short link or long link? =

Both work. Short links (bx3.space/p/…) last up to one year. In WooCommerce products the plugin swaps them for the long link, which does not expire when the link was created with “No expiry”. In the shortcode, paste the long link (“Copy the long link” on bx3.space) for a button that never expires.

= Can the payment page open inside my site? =

No. bx3.space refuses to be shown inside other sites, so nobody can put it in a fake page. The button opens it in a new tab.

= Does it work without WooCommerce? =

Yes, with the shortcode on any page or post.

== Changelog ==

= 1.0.0 =
* First version: WooCommerce tab, button on the product page (classic and block themes), “Only BEEXTREE”, shortcode, 10 languages, Italian translation of the settings.
