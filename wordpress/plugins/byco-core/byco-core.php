<?php
/**
 * Plugin Name:       Byco Core
 * Description:       Projects, prices, enquiries and search settings for byco.dev. Kept apart from the theme so nothing is lost if the design changes.
 * Version:           1.4.2
 * Requires at least: 6.6
 * Requires PHP:      8.0
 * Author:            Built by Cole
 * License:           GPL-2.0-or-later
 * Text Domain:       byco
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

define( 'BYCO_VERSION', '1.4.2' );
define( 'BYCO_FILE', __FILE__ );
define( 'BYCO_DIR', plugin_dir_path( __FILE__ ) );
define( 'BYCO_URL', plugin_dir_url( __FILE__ ) );

foreach ( array( 'settings', 'projects', 'enquiries', 'blocks', 'seo', 'redirects', 'chat', 'setup' ) as $byco_part ) {
	require_once BYCO_DIR . 'inc/' . $byco_part . '.php';
}

register_activation_hook(
	__FILE__,
	static function () {
		byco_register_projects();
		byco_register_enquiries();
		flush_rewrite_rules();
	}
);
register_deactivation_hook( __FILE__, 'flush_rewrite_rules' );
