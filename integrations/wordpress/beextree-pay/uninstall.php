<?php
/**
 * Removes the plugin settings when the plugin is deleted.
 * The links saved in the products stay, so a reinstall finds them again.
 *
 * @package BeextreePay
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'beextree_pay_settings' );
