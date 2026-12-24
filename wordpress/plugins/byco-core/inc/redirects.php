<?php
/**
 * Keeps old byco.dev addresses working and Search Console verified.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

function byco_request_path(): string {
	$uri = isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/';
	return trim( (string) wp_parse_url( $uri, PHP_URL_PATH ), '/' );
}

add_action(
	'template_redirect',
	static function () {
		if ( ! is_404() ) {
			return;
		}
		$path  = byco_request_path();
		$files = preg_split( '/\s+/', (string) byco_setting( 'google_verify' ), -1, PREG_SPLIT_NO_EMPTY );
		if ( in_array( $path, $files, true ) && preg_match( '/^google[0-9a-f]+\.html$/', $path ) ) {
			status_header( 200 );
			header( 'Content-Type: text/html; charset=utf-8' );
			echo 'google-site-verification: ' . esc_html( $path );
			exit;
		}
		if ( 'sitemap.xml' === $path ) {
			wp_safe_redirect( home_url( '/wp-sitemap.xml' ), 301 );
			exit;
		}
		$old = array( 'index', 'work', 'prices', 'videos', 'about', 'contact', 'thumbnails', 'porthcawl', 'bridgend', 'website-cost', 'privacy', 'terms' );
		if ( preg_match( '/^([a-z-]+)\.html$/', $path, $m ) && in_array( $m[1], $old, true ) ) {
			$to = home_url( 'index' === $m[1] ? '/' : '/' . $m[1] . '/' );
			if ( 'contact' === $m[1] && isset( $_GET['need'] ) ) {
				$to = add_query_arg( 'need', sanitize_title( wp_unslash( $_GET['need'] ) ), $to );
			}
			wp_safe_redirect( $to, 301 );
			exit;
		}
	},
	1
);
