<?php
/**
 * First-run setup: adds the pages, projects and images the theme expects.
 * It only ever adds. A page already using one of the addresses is kept as a draft, never deleted.
 *
 * Runs once when the plugin is switched on. Also: wp byco setup
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

register_activation_hook( BYCO_FILE, 'byco_run_setup' );

function byco_run_setup(): void {
	if ( get_option( 'byco_setup_done' ) ) {
		return;
	}
	byco_register_projects();
	byco_register_enquiries();
	require_once BYCO_DIR . 'seed/content.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/file.php';

	foreach ( byco_seed_projects() as $order => $project ) {
		byco_add_project( $project, $order + 1 );
	}
	$private = BYCO_DIR . 'seed/private/projects.php';
	if ( is_readable( $private ) ) {
		foreach ( (array) require $private as $project ) {
			byco_add_project( $project, 90 );
		}
	}
	foreach ( byco_seed_pages() as $slug => $page ) {
		$id = byco_add_page( $slug, $page );
		if ( 'home' === $slug && $id ) {
			update_option( 'show_on_front', 'page' );
			update_option( 'page_on_front', $id );
		}
		if ( 'privacy' === $slug && $id ) {
			update_option( 'wp_page_for_privacy_policy', $id );
		}
	}
	if ( ! get_option( 'permalink_structure' ) ) {
		global $wp_rewrite;
		$wp_rewrite->set_permalink_structure( '/%postname%/' );
	}
	update_option( 'byco_setup_done', BYCO_VERSION );
	flush_rewrite_rules();
}

function byco_add_page( string $slug, array $page ): int {
	$old = get_page_by_path( $slug );
	if ( $old ) {
		wp_update_post(
			array(
				'ID'          => $old->ID,
				'post_status' => 'draft',
				'post_name'   => $slug . '-before-rebuild',
				'post_title'  => $old->post_title . ' (before rebuild)',
			)
		);
	}
	$id = wp_insert_post(
		wp_slash(
			array(
				'post_type'      => 'page',
				'post_status'    => 'publish',
				'post_name'      => $slug,
				'post_title'     => $page['title'],
				'post_excerpt'   => $page['lead'] ?? '',
				'post_content'   => $page['content'],
				'comment_status' => 'closed',
				'ping_status'    => 'closed',
				'page_template'  => $page['template'] ?? '',
				'meta_input'     => array(
					'_byco_seo_title' => $page['seo_title'],
					'_byco_seo_desc'  => $page['seo_desc'],
				),
			)
		)
	);
	return is_wp_error( $id ) ? 0 : $id;
}

function byco_add_image( string $file, string $alt, int $parent ): int {
	$source = BYCO_DIR . 'seed/' . $file;
	if ( ! is_readable( $source ) ) {
		return 0;
	}
	$upload = wp_upload_bits( basename( $file ), null, (string) file_get_contents( $source ) ); // phpcs:ignore
	if ( ! empty( $upload['error'] ) ) {
		return 0;
	}
	$id = wp_insert_attachment(
		array(
			'post_mime_type' => 'image/webp',
			'post_title'     => sanitize_text_field( pathinfo( $file, PATHINFO_FILENAME ) ),
			'post_status'    => 'inherit',
		),
		$upload['file'],
		$parent
	);
	wp_update_attachment_metadata( $id, wp_generate_attachment_metadata( $id, $upload['file'] ) );
	update_post_meta( $id, '_wp_attachment_image_alt', $alt );
	return (int) $id;
}

function byco_add_project( array $project, int $order ): void {
	if ( get_page_by_path( $project['slug'], OBJECT, 'byco_project' ) ) {
		return;
	}
	$id = wp_insert_post(
		array(
			'post_type'   => 'byco_project',
			'post_status' => 'draft',
			'post_name'   => $project['slug'],
			'post_title'  => $project['title'],
			'menu_order'  => $order,
		)
	);
	if ( ! $id || is_wp_error( $id ) ) {
		return;
	}
	byco_fill_project( $id, $project );
}

/** Puts the starting images, text and details into a project. */
function byco_fill_project( int $id, array $project ): void {
	$images = array();
	foreach ( $project['images'] as $key => $image ) {
		$images[ $key ] = byco_add_image( $image[0], $image[1], $id );
	}
	wp_update_post(
		wp_slash(
			array(
				'ID'           => $id,
				'post_status'  => $project['status'],
				'post_name'    => $project['slug'],
				'post_excerpt' => $project['summary'],
				'post_content' => call_user_func( $project['content'], $images ),
			)
		)
	);
	set_post_thumbnail( $id, $images['desktop'] );
	$meta = array(
		'_byco_relation'  => $project['relation'],
		'_byco_url'       => $project['url'],
		'_byco_colour'    => $project['colour'],
		'_byco_mobile'    => $images['mobile'] ?? 0,
		'_byco_alt_shot'  => $images['second'] ?? 0,
		'_byco_seo_title' => $project['seo_title'],
		'_byco_seo_desc'  => $project['seo_desc'],
	);
	foreach ( $meta as $key => $value ) {
		update_post_meta( $id, $key, $value );
	}
	$terms = array();
	foreach ( $project['services'] as $name ) {
		$term = term_exists( $name, 'byco_service' );
		$term = $term ? $term : wp_insert_term( $name, 'byco_service' );
		if ( ! is_wp_error( $term ) ) {
			$terms[] = (int) $term['term_id'];
		}
	}
	wp_set_object_terms( $id, $terms, 'byco_service' );
}

if ( defined( 'WP_CLI' ) && WP_CLI ) {
	WP_CLI::add_command(
		'byco setup',
		static function () {
			byco_run_setup();
			WP_CLI::success( 'Byco pages and projects are in place.' );
		}
	);
}

// Sites set up before the black, white and green palette: move the two starting project colours across, once.
add_action( 'wp_loaded', 'byco_update_palette' );
function byco_update_palette(): void {
	if ( '2' === get_option( 'byco_palette' ) ) {
		return;
	}
	update_option( 'byco_palette', '2' );
	$swap = array( '#F2B544' => '#17573A', '#C9B4FF' => '#E9E9E9' );
	foreach ( get_posts( array( 'post_type' => 'byco_project', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $id ) {
		$colour = strtoupper( (string) get_post_meta( $id, '_byco_colour', true ) );
		if ( isset( $swap[ $colour ] ) ) {
			update_post_meta( $id, '_byco_colour', $swap[ $colour ] );
		}
	}
}

// Sites that had the 1.3 homepage go back to the sliced one, once. The other version stays in the page's revisions.
add_action( 'wp_loaded', 'byco_update_home' );
function byco_update_home(): void {
	if ( ! get_option( 'byco_setup_done' ) || '4' === get_option( 'byco_home' ) ) {
		return;
	}
	update_option( 'byco_home', '4' );
	$home = get_post( (int) get_option( 'page_on_front' ) );
	if ( ! $home || ! str_contains( $home->post_content, 'hero__say' ) ) {
		return; // Already sliced, or rebuilt by hand.
	}
	require_once BYCO_DIR . 'seed/content.php';
	wp_save_post_revision( $home->ID );
	kses_remove_filters();
	wp_update_post( wp_slash( array( 'ID' => $home->ID, 'post_content' => byco_seed_pages()['home']['content'] ) ) );
	kses_init();
}

// nshinjimedia.co.uk was rebuilt in December 2026. Swap older pictures and text for the current ones, once.
add_action( 'wp_loaded', 'byco_update_nshinji' );
function byco_update_nshinji(): void {
	if ( ! get_option( 'byco_setup_done' ) || '3' === get_option( 'byco_nshinji' ) ) {
		return;
	}
	update_option( 'byco_nshinji', '3' );
	$post = get_page_by_path( 'nshinji-media', OBJECT, 'byco_project' );
	$alt  = $post ? (string) get_post_meta( (int) get_post_thumbnail_id( $post ), '_wp_attachment_image_alt', true ) : '';
	if ( ! str_contains( $alt, 'purple' ) && ! str_contains( $alt, 'a black and white page' ) ) {
		return;
	}
	require_once BYCO_DIR . 'seed/content.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/file.php';
	foreach ( byco_seed_projects() as $project ) {
		if ( 'nshinji-media' === $project['slug'] ) {
			$project['status'] = $post->post_status;
			kses_remove_filters();
			byco_fill_project( $post->ID, $project );
			kses_init();
		}
	}
}
