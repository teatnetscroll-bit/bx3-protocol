<?php
/**
 * Plugin Name:       BEEXTREE – Pay with BEEXTREE
 * Plugin URI:        https://www.bx3.space/shops/
 * Description:       Adds the “Pay with BEEXTREE” button to your digital products. The buyer pays in USDC or EURC on Solana, checks the file for 60 seconds and then receives it automatically.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            BEEXTREE
 * Author URI:        https://www.bx3.space/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       beextree-pay
 * Domain Path:       /languages
 * WC requires at least: 8.0
 * WC tested up to:   11.3
 *
 * @package BeextreePay
 */

defined( 'ABSPATH' ) || exit;

define( 'BEEXTREE_PAY_VERSION', '1.0.0' );
define( 'BEEXTREE_PAY_FILE', __FILE__ );

/**
 * The whole plugin. It only shows a button that opens the BEEXTREE payment page on bx3.space:
 * payments, the 60-second check and the delivery of the file all happen there, not on this site.
 */
final class Beextree_Pay {

	const OPTION = 'beextree_pay_settings';
	const META   = '_beextree_link';
	const SITE   = 'https://www.bx3.space';

	/**
	 * Products whose button is already on the page (classic themes and block themes can both ask for it).
	 *
	 * @var array
	 */
	private static $rendered = array();

	/** Hooks. */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'load_textdomain' ) );
		add_shortcode( 'beextree', array( __CLASS__, 'shortcode' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'register_assets' ) );
		add_action( 'before_woocommerce_init', array( __CLASS__, 'declare_wc_compat' ) );

		add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
		add_action( 'admin_menu', array( __CLASS__, 'admin_menu' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'admin_assets' ) );
		add_action( 'admin_notices', array( __CLASS__, 'admin_notices' ) );
		add_action( 'admin_head', array( __CLASS__, 'admin_head' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( BEEXTREE_PAY_FILE ), array( __CLASS__, 'action_links' ) );

		add_filter( 'woocommerce_product_data_tabs', array( __CLASS__, 'product_tab' ) );
		add_action( 'woocommerce_product_data_panels', array( __CLASS__, 'product_panel' ) );
		add_action( 'woocommerce_admin_process_product_object', array( __CLASS__, 'save_product' ) );

		add_action( 'woocommerce_single_product_summary', array( __CLASS__, 'render_classic' ), 31 );
		add_filter( 'render_block', array( __CLASS__, 'render_block' ), 10, 3 );
		add_filter( 'woocommerce_is_purchasable', array( __CLASS__, 'is_purchasable' ), 20, 2 );
		add_filter( 'woocommerce_variation_is_purchasable', array( __CLASS__, 'is_purchasable' ), 20, 2 );
	}

	/** Translations shipped in /languages. */
	public static function load_textdomain() {
		load_plugin_textdomain( 'beextree-pay', false, dirname( plugin_basename( BEEXTREE_PAY_FILE ) ) . '/languages' );
	}

	/** The plugin does not touch orders or the checkout, so it works with every WooCommerce storage mode. */
	public static function declare_wc_compat() {
		if ( class_exists( '\Automattic\WooCommerce\Utilities\FeaturesUtil' ) ) {
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', BEEXTREE_PAY_FILE, true );
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'cart_checkout_blocks', BEEXTREE_PAY_FILE, true );
		}
	}

	// ------------------------------------------------------------------ texts of the button (same as bx3.space)

	/** Button label in the 10 languages of bx3.space. */
	public static function labels() {
		return array(
			'it' => 'Paga con BEEXTREE',
			'en' => 'Pay with BEEXTREE',
			'es' => 'Pagar con BEEXTREE',
			'fr' => 'Payer avec BEEXTREE',
			'de' => 'Mit BEEXTREE bezahlen',
			'pt' => 'Pagar com BEEXTREE',
			'ru' => 'Оплатить через BEEXTREE',
			'zh' => '用 BEEXTREE 付款',
			'ja' => 'BEEXTREE で支払う',
			'ar' => 'ادفع عبر BEEXTREE',
		);
	}

	/** Short note under the button. */
	public static function notes() {
		return array(
			'it' => 'Pagamento protetto in USDC o EURC su Solana: controlli il file prima che il pagamento sia definitivo.',
			'en' => 'Protected payment in USDC or EURC on Solana: you check the file before the payment is final.',
			'es' => 'Pago protegido en USDC o EURC en Solana: compruebas el archivo antes de que el pago sea definitivo.',
			'fr' => 'Paiement protégé en USDC ou EURC sur Solana : vous vérifiez le fichier avant que le paiement soit définitif.',
			'de' => 'Geschützte Zahlung in USDC oder EURC auf Solana: Du prüfst die Datei, bevor die Zahlung endgültig ist.',
			'pt' => 'Pagamento protegido em USDC ou EURC na Solana: você confere o arquivo antes de o pagamento ser definitivo.',
			'ru' => 'Защищённый платёж в USDC или EURC в сети Solana: вы проверяете файл до того, как платёж станет окончательным.',
			'zh' => '在 Solana 上用 USDC 或 EURC 受保护付款：付款最终确认前，你可以先检查文件。',
			'ja' => 'Solana 上の USDC または EURC による保護された支払い：支払いが確定する前にファイルを確認できます。',
			'ar' => 'دفع محمي بعملة USDC أو EURC على شبكة Solana: تتحقق من الملف قبل أن يصبح الدفع نهائيًا.',
		);
	}

	/** Language names for the settings page. */
	private static function language_names() {
		return array(
			'it' => 'Italiano',
			'en' => 'English',
			'es' => 'Español',
			'fr' => 'Français',
			'de' => 'Deutsch',
			'pt' => 'Português',
			'ru' => 'Русский',
			'zh' => '中文',
			'ja' => '日本語',
			'ar' => 'العربية',
		);
	}

	// ------------------------------------------------------------------ settings

	/** Default settings. */
	public static function defaults() {
		return array(
			'lang'  => 'auto',
			'style' => 'dark',
			'note'  => 1,
			'only'  => 0,
		);
	}

	/** Current settings, always complete. */
	public static function settings() {
		$saved = get_option( self::OPTION, array() );
		return wp_parse_args( is_array( $saved ) ? $saved : array(), self::defaults() );
	}

	/**
	 * Only known values are kept.
	 *
	 * @param mixed $in Values sent by the settings form.
	 * @return array
	 */
	public static function sanitize_settings( $in ) {
		$in    = is_array( $in ) ? $in : array();
		$out   = self::defaults();
		$langs = array_merge( array( 'auto' ), array_keys( self::labels() ) );
		if ( isset( $in['lang'] ) && in_array( $in['lang'], $langs, true ) ) {
			$out['lang'] = $in['lang'];
		}
		if ( isset( $in['style'] ) && in_array( $in['style'], array( 'dark', 'light' ), true ) ) {
			$out['style'] = $in['style'];
		}
		$out['note'] = empty( $in['note'] ) ? 0 : 1;
		$out['only'] = empty( $in['only'] ) ? 0 : 1;
		return $out;
	}

	/** Registers the option with its sanitizer. */
	public static function register_settings() {
		register_setting(
			'beextree_pay',
			self::OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( __CLASS__, 'sanitize_settings' ),
				'default'           => self::defaults(),
			)
		);
	}

	/** Settings → BEEXTREE. */
	public static function admin_menu() {
		add_options_page( 'BEEXTREE', 'BEEXTREE', 'manage_options', 'beextree-pay', array( __CLASS__, 'settings_page' ) );
	}

	/**
	 * "Settings" link in the list of plugins.
	 *
	 * @param array $links Existing links.
	 * @return array
	 */
	public static function action_links( $links ) {
		$url = admin_url( 'options-general.php?page=beextree-pay' );
		array_unshift( $links, '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Settings', 'beextree-pay' ) . '</a>' );
		return $links;
	}

	/** Guide for shops on bx3.space, in Italian for Italian dashboards. */
	private static function guide_url() {
		$locale = function_exists( 'get_user_locale' ) ? get_user_locale() : get_locale();
		return 0 === strpos( (string) $locale, 'it' ) ? self::SITE . '/it/negozi/' : self::SITE . '/shops/';
	}

	/** Settings page. */
	public static function settings_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$s     = self::settings();
		$names = self::language_names();
		$guide = self::guide_url();
		$wc    = class_exists( 'WooCommerce' );
		?>
		<div class="wrap beextree-pay-admin">
			<h1><?php echo esc_html__( 'BEEXTREE – Pay with BEEXTREE', 'beextree-pay' ); ?></h1>
			<p><?php echo esc_html__( 'Add the “Pay with BEEXTREE” button to your digital products. The buyer pays in USDC or EURC: the money waits in a smart contract on Solana while they check the file for 60 seconds, then the file reaches them automatically. You do not need to send anything.', 'beextree-pay' ); ?></p>
			<h2><?php echo esc_html__( 'How to add the button to a product', 'beextree-pay' ); ?></h2>
			<ol>
				<li><?php echo esc_html__( 'Create the payment link of the product at bx3.space and choose “No expiry” as link validity. The same link can be paid by all your customers.', 'beextree-pay' ); ?></li>
				<li><?php echo esc_html__( 'Open the product in WooCommerce, go to the BEEXTREE tab and paste the link.', 'beextree-pay' ); ?></li>
				<li><?php echo esc_html__( 'Update the product: the button appears on the product page.', 'beextree-pay' ); ?></li>
			</ol>
			<p>
				<a class="button" href="<?php echo esc_url( self::SITE . '/' ); ?>" target="_blank" rel="noopener"><?php echo esc_html__( 'Create a link at bx3.space', 'beextree-pay' ); ?></a>
				<a class="button" href="<?php echo esc_url( $guide ); ?>" target="_blank" rel="noopener"><?php echo esc_html__( 'Guide for shops', 'beextree-pay' ); ?></a>
			</p>

			<form method="post" action="options.php">
				<?php settings_fields( 'beextree_pay' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="beextree-pay-lang"><?php echo esc_html__( 'Button language', 'beextree-pay' ); ?></label></th>
						<td>
							<select id="beextree-pay-lang" name="<?php echo esc_attr( self::OPTION ); ?>[lang]">
								<option value="auto" <?php selected( $s['lang'], 'auto' ); ?>><?php echo esc_html__( 'Automatic (language of the site)', 'beextree-pay' ); ?></option>
								<?php foreach ( $names as $code => $name ) : ?>
									<option value="<?php echo esc_attr( $code ); ?>" <?php selected( $s['lang'], $code ); ?>><?php echo esc_html( $name ); ?></option>
								<?php endforeach; ?>
							</select>
						</td>
					</tr>
					<tr>
						<th scope="row"><?php echo esc_html__( 'Button style', 'beextree-pay' ); ?></th>
						<td>
							<fieldset>
								<label><input type="radio" name="<?php echo esc_attr( self::OPTION ); ?>[style]" value="dark" <?php checked( $s['style'], 'dark' ); ?>> <?php echo esc_html__( 'Black (for light sites)', 'beextree-pay' ); ?></label><br>
								<label><input type="radio" name="<?php echo esc_attr( self::OPTION ); ?>[style]" value="light" <?php checked( $s['style'], 'light' ); ?>> <?php echo esc_html__( 'White (for dark sites)', 'beextree-pay' ); ?></label>
							</fieldset>
						</td>
					</tr>
					<tr>
						<th scope="row"><?php echo esc_html__( 'Note under the button', 'beextree-pay' ); ?></th>
						<td>
							<label><input type="checkbox" name="<?php echo esc_attr( self::OPTION ); ?>[note]" value="1" <?php checked( (int) $s['note'], 1 ); ?>> <?php echo esc_html__( 'Show a short note that explains the protected payment', 'beextree-pay' ); ?></label>
						</td>
					</tr>
					<tr>
						<th scope="row"><?php echo esc_html__( 'Only BEEXTREE', 'beextree-pay' ); ?></th>
						<td>
							<label><input type="checkbox" name="<?php echo esc_attr( self::OPTION ); ?>[only]" value="1" <?php checked( (int) $s['only'], 1 ); ?> <?php disabled( ! $wc ); ?>> <?php echo esc_html__( 'On products with a BEEXTREE link, hide “Add to cart”', 'beextree-pay' ); ?></label>
							<p class="description"><?php echo esc_html( $wc ? __( 'The price stays visible: the buyer pays only with the BEEXTREE button.', 'beextree-pay' ) : __( 'Needs WooCommerce.', 'beextree-pay' ) ); ?></p>
						</td>
					</tr>
				</table>
				<?php submit_button(); ?>
			</form>

			<h2><?php echo esc_html__( 'Preview', 'beextree-pay' ); ?></h2>
			<?php echo self::button_html( $guide ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in button_html(). ?>

			<h2><?php echo esc_html__( 'On any page or post', 'beextree-pay' ); ?></h2>
			<p><?php echo esc_html__( 'Use this shortcode, with the link of the product:', 'beextree-pay' ); ?></p>
			<p><code>[beextree link="https://www.bx3.space/p/…"]</code></p>
			<p class="description"><?php echo esc_html__( 'Short links (bx3.space/p/…) work for up to one year. For a button that never expires, use the long link: “Copy the long link” on bx3.space. In WooCommerce products the plugin switches to the long link by itself.', 'beextree-pay' ); ?></p>
		</div>
		<?php
	}

	// ------------------------------------------------------------------ links

	/**
	 * Accepts only BEEXTREE payment links and returns their normalized form.
	 *   short: https://www.bx3.space/p/CODE (12 base58 characters)
	 *   long:  https://www.bx3.space/pay/?bx3=HEX (the encrypted package)
	 *
	 * @param string $raw What the shop pasted.
	 * @return array|null array( 'type' => 'short'|'long', 'url' => string, 'code' => string ) or null.
	 */
	public static function parse_link( $raw ) {
		$raw = trim( (string) $raw );
		if ( '' === $raw || strlen( $raw ) > 7000 ) {
			return null;
		}
		if ( ! preg_match( '#^https?://#i', $raw ) ) {
			$raw = 'https://' . $raw;
		}
		$p = wp_parse_url( $raw );
		if ( ! is_array( $p ) || empty( $p['host'] ) || isset( $p['port'] ) || isset( $p['user'] ) || isset( $p['pass'] ) ) {
			return null;
		}
		$host = strtolower( $p['host'] );
		if ( 'bx3.space' !== $host && 'www.bx3.space' !== $host ) {
			return null;
		}
		$path = isset( $p['path'] ) ? $p['path'] : '/';
		if ( preg_match( '#^/p/([1-9A-HJ-NP-Za-km-z]{12})/?$#', $path, $m ) ) {
			return array(
				'type' => 'short',
				'code' => $m[1],
				'url'  => self::SITE . '/p/' . $m[1],
			);
		}
		if ( in_array( $path, array( '/', '/pay', '/pay/' ), true ) && ! empty( $p['query'] ) ) {
			parse_str( $p['query'], $q );
			if ( isset( $q['bx3'] ) && is_string( $q['bx3'] ) && preg_match( '/^[0-9a-fA-F]{80,6000}$/', $q['bx3'] ) ) {
				return array(
					'type' => 'long',
					'code' => '',
					'url'  => self::SITE . '/pay/?bx3=' . $q['bx3'],
				);
			}
		}
		return null;
	}

	/**
	 * Asks bx3.space for the long link behind a short one (the same request the payment page makes).
	 *
	 * @param string $code 12-character code.
	 * @return array array( 'state' => 'ok'|'notfound'|'down', 'url' => string ).
	 */
	private static function resolve_short( $code ) {
		$r = wp_safe_remote_post(
			self::SITE . '/api/link',
			array(
				'timeout'     => 8,
				'redirection' => 0,
				'user-agent'  => 'BEEXTREE-WordPress/' . BEEXTREE_PAY_VERSION,
				'headers'     => array(
					'Content-Type' => 'application/json',
					'Accept'       => 'application/json',
				),
				'body'        => wp_json_encode(
					array(
						'action' => 'get',
						'code'   => $code,
					)
				),
			)
		);
		if ( is_wp_error( $r ) ) {
			return array( 'state' => 'down' );
		}
		$status = (int) wp_remote_retrieve_response_code( $r );
		$json   = json_decode( wp_remote_retrieve_body( $r ), true );
		if ( 200 === $status && is_array( $json ) && ! empty( $json['ok'] ) && isset( $json['bx3'] ) && is_string( $json['bx3'] ) && preg_match( '/^[0-9a-fA-F]{80,6000}$/', $json['bx3'] ) ) {
			return array(
				'state' => 'ok',
				'url'   => self::SITE . '/pay/?bx3=' . $json['bx3'],
			);
		}
		if ( 404 === $status || 400 === $status ) {
			return array( 'state' => 'notfound' );
		}
		return array( 'state' => 'down' );
	}

	/**
	 * Saved link of a product (or of the parent of a variation), already checked.
	 *
	 * @param int $product_id Product ID.
	 * @return string URL or ''.
	 */
	public static function product_link( $product_id ) {
		$value  = get_post_meta( (int) $product_id, self::META, true );
		$parsed = is_string( $value ) ? self::parse_link( $value ) : null;
		return $parsed ? $parsed['url'] : '';
	}

	// ------------------------------------------------------------------ WooCommerce product editor

	/**
	 * BEEXTREE tab in "Product data".
	 *
	 * @param array $tabs Tabs.
	 * @return array
	 */
	public static function product_tab( $tabs ) {
		$tabs['beextree'] = array(
			'label'    => 'BEEXTREE',
			'target'   => 'beextree_product_data',
			'class'    => array(),
			'priority' => 75,
		);
		return $tabs;
	}

	/** Content of the BEEXTREE tab. */
	public static function product_panel() {
		global $post;
		$value  = ( $post instanceof WP_Post ) ? (string) get_post_meta( $post->ID, self::META, true ) : '';
		$parsed = '' !== $value ? self::parse_link( $value ) : null;
		echo '<div id="beextree_product_data" class="panel woocommerce_options_panel hidden">';
		echo '<div class="options_group">';
		echo '<p>' . esc_html__( 'Create the payment link of this product at bx3.space, with “No expiry” as validity, then paste it here. The same link can be paid by all your customers, and the file reaches each of them automatically.', 'beextree-pay' ) . ' <a href="' . esc_url( self::SITE . '/' ) . '" target="_blank" rel="noopener">' . esc_html__( 'Create a link', 'beextree-pay' ) . '</a></p>';
		woocommerce_wp_text_input(
			array(
				'id'          => 'beextree_link',
				'value'       => $value,
				'label'       => esc_html__( 'BEEXTREE link', 'beextree-pay' ),
				'placeholder' => 'https://www.bx3.space/p/…',
				'description' => esc_html__( 'Leave empty to remove the button.', 'beextree-pay' ),
				'desc_tip'    => false,
			)
		);
		if ( $parsed ) {
			$state = 'long' === $parsed['type']
				? __( 'Button active, with the permanent link.', 'beextree-pay' )
				: __( 'Button active, with the short link: it works for up to one year. Update the product to switch to the permanent link.', 'beextree-pay' );
			echo '<p><strong>' . esc_html( $state ) . '</strong> <a href="' . esc_url( $parsed['url'] ) . '" target="_blank" rel="noopener">' . esc_html__( 'Open the payment page', 'beextree-pay' ) . '</a></p>';
		} elseif ( '' !== $value ) {
			echo '<p><strong>' . esc_html__( 'The saved link is not valid: the button is hidden.', 'beextree-pay' ) . '</strong></p>';
		} else {
			echo '<p>' . esc_html__( 'No link: the button is hidden.', 'beextree-pay' ) . '</p>';
		}
		echo '</div></div>';
	}

	/**
	 * Saves the link. WooCommerce has already checked the nonce and the user's permission before this hook.
	 *
	 * @param WC_Product $product Product being saved.
	 */
	public static function save_product( $product ) {
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- checked by WooCommerce (woocommerce_meta_nonce).
		if ( ! isset( $_POST['beextree_link'] ) ) {
			return;
		}
		$raw = trim( sanitize_text_field( wp_unslash( $_POST['beextree_link'] ) ) );
		// phpcs:enable
		$old = (string) $product->get_meta( self::META, true );
		if ( '' === $raw ) {
			if ( '' !== $old ) {
				$product->delete_meta_data( self::META );
				self::notice( 'info', __( 'BEEXTREE link removed: the button is hidden.', 'beextree-pay' ) );
			}
			return;
		}
		$parsed = self::parse_link( $raw );
		if ( ! $parsed ) {
			self::notice( 'error', __( 'This is not a BEEXTREE payment link, so it was not saved. Paste the link you created at bx3.space, for example https://www.bx3.space/p/…', 'beextree-pay' ) );
			return;
		}
		$url = $parsed['url'];
		if ( 'short' === $parsed['type'] ) {
			$res = self::resolve_short( $parsed['code'] );
			if ( 'notfound' === $res['state'] ) {
				self::notice( 'error', __( 'This BEEXTREE link does not exist or has expired, so it was not saved. Create a new one at bx3.space, with “No expiry”.', 'beextree-pay' ) );
				return;
			}
			if ( 'ok' === $res['state'] ) {
				$url = $res['url'];
			} else {
				self::notice( 'warning', __( 'bx3.space could not be reached, so the short link was saved: it works for up to one year. Update the product again later to switch to the permanent link.', 'beextree-pay' ) );
			}
		}
		$product->update_meta_data( self::META, $url );
		if ( $url !== $old ) {
			self::notice( 'success', __( 'BEEXTREE button saved: it now appears on the product page.', 'beextree-pay' ) );
		}
	}

	/**
	 * Message for the next admin page (WooCommerce redirects after saving).
	 *
	 * @param string $type    error|warning|success|info.
	 * @param string $message Text.
	 */
	private static function notice( $type, $message ) {
		$key  = 'beextree_pay_notice_' . get_current_user_id();
		$list = get_transient( $key );
		$list = is_array( $list ) ? $list : array();
		$list[] = array(
			'type' => $type,
			'msg'  => $message,
		);
		set_transient( $key, $list, 300 );
	}

	/** Shows the saved messages once. */
	public static function admin_notices() {
		$key  = 'beextree_pay_notice_' . get_current_user_id();
		$list = get_transient( $key );
		if ( ! is_array( $list ) || ! $list ) {
			return;
		}
		delete_transient( $key );
		foreach ( $list as $n ) {
			$type = ( is_array( $n ) && isset( $n['type'] ) && in_array( $n['type'], array( 'error', 'warning', 'success', 'info' ), true ) ) ? $n['type'] : 'info';
			$msg  = ( is_array( $n ) && isset( $n['msg'] ) ) ? (string) $n['msg'] : '';
			printf( '<div class="notice notice-%1$s is-dismissible"><p><strong>BEEXTREE:</strong> %2$s</p></div>', esc_attr( $type ), esc_html( $msg ) );
		}
	}

	/** Lock icon for the BEEXTREE tab of the product editor. */
	public static function admin_head() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( $screen && 'product' === $screen->id ) {
			echo '<style>#woocommerce-product-data ul.wc-tabs li.beextree_options a::before{content:"\f160";}</style>';
		}
	}

	// ------------------------------------------------------------------ the button

	/** Stylesheet, loaded only where a button can appear. */
	public static function register_assets() {
		wp_register_style( 'beextree-pay', plugins_url( 'assets/beextree-pay.css', BEEXTREE_PAY_FILE ), array(), BEEXTREE_PAY_VERSION );
		if ( is_singular() ) {
			$id   = get_queried_object_id();
			$post = get_post( $id );
			if ( ( $post && has_shortcode( $post->post_content, 'beextree' ) ) || ( 'product' === get_post_type( $id ) && self::product_link( $id ) ) ) {
				wp_enqueue_style( 'beextree-pay' );
			}
		}
	}

	/**
	 * Stylesheet for the preview on the settings page.
	 *
	 * @param string $hook Admin page.
	 */
	public static function admin_assets( $hook ) {
		if ( 'settings_page_beextree-pay' === $hook ) {
			wp_enqueue_style( 'beextree-pay', plugins_url( 'assets/beextree-pay.css', BEEXTREE_PAY_FILE ), array(), BEEXTREE_PAY_VERSION );
		}
	}

	/**
	 * Language of the button: chosen in the settings, or the language of the site.
	 *
	 * @param string $lang Code or 'auto'.
	 * @return string
	 */
	private static function resolve_lang( $lang ) {
		$labels = self::labels();
		if ( 'auto' === $lang || ! isset( $labels[ $lang ] ) ) {
			$lang = strtolower( substr( (string) get_locale(), 0, 2 ) );
		}
		return isset( $labels[ $lang ] ) ? $lang : 'en';
	}

	/**
	 * HTML of the button. Everything is escaped here.
	 *
	 * @param string $url  Checked payment link.
	 * @param array  $args lang, style, note.
	 * @return string
	 */
	public static function button_html( $url, $args = array() ) {
		$s     = self::settings();
		$args  = wp_parse_args(
			$args,
			array(
				'lang'  => $s['lang'],
				'style' => $s['style'],
				'note'  => $s['note'],
			)
		);
		$lang  = self::resolve_lang( $args['lang'] );
		$style = 'light' === $args['style'] ? 'light' : 'dark';
		$label = self::labels()[ $lang ];
		$note  = self::notes()[ $lang ];
		if ( wp_style_is( 'beextree-pay', 'registered' ) ) {
			wp_enqueue_style( 'beextree-pay' );
		}
		$html  = '<div class="beextree-pay" lang="' . esc_attr( $lang ) . '"' . ( 'ar' === $lang ? ' dir="rtl"' : '' ) . '>';
		$html .= '<a class="beextree-pay-btn beextree-pay-btn--' . esc_attr( $style ) . '" href="' . esc_url( $url ) . '" target="_blank" rel="noopener">';
		$html .= '<svg class="beextree-pay-lock" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false"><path d="M3.5 7.5V5a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="1" y="7.5" width="13" height="9" rx="1" fill="currentColor"/></svg>';
		$html .= '<span>' . esc_html( $label ) . '</span></a>';
		if ( ! empty( $args['note'] ) ) {
			$html .= '<p class="beextree-pay-note">' . esc_html( $note ) . '</p>';
		}
		$html .= '</div>';
		return $html;
	}

	/**
	 * Automatic button of a product, once per page: classic themes and block themes can both ask for it.
	 * The [beextree] shortcode does not count here: it is always shown where the shop put it.
	 *
	 * @param int $product_id Product ID.
	 * @return string
	 */
	public static function product_button( $product_id ) {
		$product_id = (int) $product_id;
		if ( ! $product_id || isset( self::$rendered[ $product_id ] ) ) {
			return '';
		}
		$url = self::product_link( $product_id );
		if ( '' === $url ) {
			return '';
		}
		self::$rendered[ $product_id ] = true;
		return self::button_html( $url );
	}

	/** Classic themes: under "Add to cart" on the product page. */
	public static function render_classic() {
		echo self::product_button( get_the_ID() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in button_html().
	}

	/**
	 * Block themes: after the "Add to cart" block of the product page.
	 *
	 * @param string        $content  Block HTML.
	 * @param array         $block    Block data.
	 * @param WP_Block|null $instance Block instance.
	 * @return string
	 */
	public static function render_block( $content, $block, $instance = null ) {
		$name = isset( $block['blockName'] ) ? $block['blockName'] : '';
		if ( 'woocommerce/add-to-cart-form' !== $name && 'woocommerce/add-to-cart-with-options' !== $name ) {
			return $content;
		}
		$id = 0;
		if ( $instance instanceof WP_Block && isset( $instance->context['postId'] ) ) {
			$id = (int) $instance->context['postId'];
		}
		if ( ! $id ) {
			$id = (int) get_the_ID();
		}
		if ( ! $id || 'product' !== get_post_type( $id ) ) {
			return $content;
		}
		return $content . self::product_button( $id );
	}

	/**
	 * "Only BEEXTREE": products with a link cannot go in the cart.
	 *
	 * @param bool       $purchasable Current value.
	 * @param WC_Product $product     Product or variation.
	 * @return bool
	 */
	public static function is_purchasable( $purchasable, $product ) {
		if ( ! $purchasable || ! is_object( $product ) || ! method_exists( $product, 'get_id' ) ) {
			return $purchasable;
		}
		$s = self::settings();
		if ( empty( $s['only'] ) ) {
			return $purchasable;
		}
		$id = ( method_exists( $product, 'is_type' ) && $product->is_type( 'variation' ) ) ? $product->get_parent_id() : $product->get_id();
		return '' !== self::product_link( $id ) ? false : $purchasable;
	}

	// ------------------------------------------------------------------ shortcode

	/**
	 * [beextree link="https://www.bx3.space/p/…" lang="it" style="dark|light" note="yes|no"]
	 * Without link, on a product page it uses the link of the product.
	 *
	 * @param array|string $atts Attributes.
	 * @return string
	 */
	public static function shortcode( $atts ) {
		$atts = shortcode_atts(
			array(
				'link'  => '',
				'lang'  => '',
				'style' => '',
				'note'  => '',
			),
			$atts,
			'beextree'
		);
		$args = array();
		if ( '' !== $atts['lang'] ) {
			$args['lang'] = sanitize_key( $atts['lang'] );
		}
		if ( in_array( $atts['style'], array( 'dark', 'light' ), true ) ) {
			$args['style'] = $atts['style'];
		}
		if ( '' !== $atts['note'] ) {
			$args['note'] = in_array( strtolower( (string) $atts['note'] ), array( '1', 'yes', 'si', 'sì', 'true', 'on' ), true ) ? 1 : 0;
		}
		if ( '' !== $atts['link'] ) {
			$parsed = self::parse_link( $atts['link'] );
			if ( $parsed ) {
				return self::button_html( $parsed['url'], $args );
			}
		} else {
			$id  = (int) get_the_ID();
			$url = $id ? self::product_link( $id ) : '';
			if ( '' !== $url ) {
				return self::button_html( $url, $args );
			}
		}
		if ( current_user_can( 'edit_posts' ) ) {
			return '<p class="beextree-pay-error">' . esc_html__( 'BEEXTREE: add a valid payment link, for example [beextree link="https://www.bx3.space/p/…"]. Only editors see this message.', 'beextree-pay' ) . '</p>';
		}
		return '';
	}
}

Beextree_Pay::init();
