<?php
/**
 * Byco theme.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

function byco_theme_version( string $file ): string {
	return (string) filemtime( get_theme_file_path( $file ) );
}

add_action(
	'after_setup_theme',
	static function () {
		add_theme_support( 'post-thumbnails' );
		add_editor_style( 'assets/css/site.css' );
		remove_theme_support( 'core-block-patterns' );
	}
);

add_action(
	'wp_enqueue_scripts',
	static function () {
		wp_enqueue_style( 'byco', get_theme_file_uri( 'assets/css/site.css' ), array(), byco_theme_version( 'assets/css/site.css' ) );
		wp_enqueue_script(
			'byco',
			get_theme_file_uri( 'assets/js/site.js' ),
			array(),
			byco_theme_version( 'assets/js/site.js' ),
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);
	}
);

add_action(
	'wp_head',
	static function () {
		echo '<link rel="preload" href="' . esc_url( get_theme_file_uri( 'assets/fonts/archivo-latin.woff2' ) ) . '" as="font" type="font/woff2" crossorigin>' . "\n";
		echo '<meta name="theme-color" content="#ffffff">' . "\n";
		if ( ! has_site_icon() ) {
			echo '<link rel="icon" href="' . esc_url( get_theme_file_uri( 'assets/img/favicon.svg' ) ) . '" type="image/svg+xml">' . "\n";
			echo '<link rel="icon" href="' . esc_url( get_theme_file_uri( 'assets/img/favicon-32.png' ) ) . '" sizes="32x32">' . "\n";
			echo '<link rel="apple-touch-icon" href="' . esc_url( get_theme_file_uri( 'assets/img/apple-touch-icon.png' ) ) . '">' . "\n";
		}
	},
	1
);

// Nothing on the site uses the emoji script or the version tag.
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );
remove_action( 'wp_enqueue_scripts', 'wp_enqueue_emoji_styles' );
remove_action( 'wp_head', 'wp_generator' );

add_action(
	'init',
	static function () {
		register_block_pattern_category( 'byco', array( 'label' => 'Byco' ) );
	}
);
