<?php
/**
 * Portfolio projects: post type, services, details box.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

add_action( 'init', 'byco_register_projects' );

/** How Byco relates to the project. Always shown, so own work never reads as client work. */
function byco_project_relations(): array {
	return array(
		'client'  => 'Client site',
		'own'     => 'My own site',
		'concept' => 'Concept, not client work',
	);
}

function byco_register_projects(): void {
	register_post_type(
		'byco_project',
		array(
			'labels'        => array(
				'name'               => 'Projects',
				'singular_name'      => 'Project',
				'add_new_item'       => 'Add project',
				'edit_item'          => 'Edit project',
				'new_item'           => 'New project',
				'view_item'          => 'View project',
				'search_items'       => 'Search projects',
				'not_found'          => 'No projects yet',
				'all_items'          => 'All projects',
				'featured_image'     => 'Desktop screenshot',
				'set_featured_image' => 'Set desktop screenshot',
			),
			'public'        => true,
			'show_in_rest'  => true,
			'menu_icon'     => 'dashicons-desktop',
			'menu_position' => 20,
			'has_archive'   => 'work',
			'rewrite'       => array(
				'slug'       => 'work',
				'with_front' => false,
			),
			'supports'      => array( 'title', 'editor', 'excerpt', 'thumbnail', 'page-attributes', 'revisions', 'custom-fields' ),
			'template'      => array(
				array( 'core/heading', array( 'content' => 'What they needed' ) ),
				array( 'core/paragraph', array( 'placeholder' => 'The situation before the site, in the client\'s own terms.' ) ),
				array( 'core/heading', array( 'content' => 'What I made' ) ),
				array( 'core/paragraph', array( 'placeholder' => 'Pages, features and the design choices behind them.' ) ),
				array( 'core/image', array( 'align' => 'wide' ) ),
				array( 'core/heading', array( 'content' => 'Why it works' ) ),
				array( 'core/paragraph', array( 'placeholder' => 'What it does for the business. Only results you can prove.' ) ),
			),
		)
	);

	register_taxonomy(
		'byco_service',
		'byco_project',
		array(
			'labels'             => array(
				'name'          => 'Services',
				'singular_name' => 'Service',
				'add_new_item'  => 'Add service',
			),
			'public'             => false,
			'publicly_queryable' => false,
			'show_ui'            => true,
			'show_in_rest'       => true,
			'show_admin_column'  => true,
			'hierarchical'       => true,
		)
	);

	$can_edit = static fn( $allowed, $key, $post_id ) => current_user_can( 'edit_post', $post_id );
	$fields   = array(
		'_byco_relation' => array( 'string', 'byco_sanitize_relation' ),
		'_byco_url'      => array( 'string', 'esc_url_raw' ),
		'_byco_colour'   => array( 'string', 'sanitize_hex_color' ),
		'_byco_mobile'   => array( 'integer', 'absint' ),
		'_byco_alt_shot' => array( 'integer', 'absint' ),
	);
	foreach ( $fields as $key => $field ) {
		register_post_meta(
			'byco_project',
			$key,
			array(
				'type'              => $field[0],
				'single'            => true,
				'show_in_rest'      => true,
				'sanitize_callback' => $field[1],
				'auth_callback'     => $can_edit,
			)
		);
	}
	add_post_type_support( 'page', 'excerpt' );
}

function byco_sanitize_relation( $value ): string {
	return array_key_exists( (string) $value, byco_project_relations() ) ? (string) $value : 'concept';
}

/** Everything a template needs to show a project. */
function byco_project( int $id ): array {
	$relation = byco_sanitize_relation( get_post_meta( $id, '_byco_relation', true ) );
	$colour   = sanitize_hex_color( (string) get_post_meta( $id, '_byco_colour', true ) );
	$colour   = $colour ? $colour : '#E9E9E9';
	$terms    = get_the_terms( $id, 'byco_service' );
	return array(
		'id'       => $id,
		'title'    => get_the_title( $id ),
		'link'     => get_permalink( $id ),
		'summary'  => get_post_field( 'post_excerpt', $id ),
		'relation' => byco_project_relations()[ $relation ],
		'url'      => esc_url_raw( (string) get_post_meta( $id, '_byco_url', true ) ),
		'colour'   => $colour,
		'ink'      => byco_ink_for( $colour ),
		'desktop'  => (int) get_post_thumbnail_id( $id ),
		'mobile'   => (int) get_post_meta( $id, '_byco_mobile', true ),
		'alt_shot' => (int) get_post_meta( $id, '_byco_alt_shot', true ),
		'services' => is_array( $terms ) ? wp_list_pluck( $terms, 'name' ) : array(),
	);
}

/** Dark or white text, whichever has the better contrast on the project colour. */
function byco_ink_for( string $hex ): string {
	$hex = ltrim( $hex, '#' );
	if ( 3 === strlen( $hex ) ) {
		$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
	}
	$lum = 0;
	foreach ( array( 0.2126, 0.7152, 0.0722 ) as $i => $weight ) {
		$c    = hexdec( substr( $hex, $i * 2, 2 ) ) / 255;
		$lum += $weight * ( $c <= 0.03928 ? $c / 12.92 : ( ( $c + 0.055 ) / 1.055 ) ** 2.4 );
	}
	return ( $lum + 0.05 ) / 0.058 > 1.05 / ( $lum + 0.05 ) ? '#0B0B0C' : '#FFFFFF';
}

/** Published projects in menu order. */
function byco_project_ids( int $limit = -1 ): array {
	return get_posts(
		array(
			'post_type'      => 'byco_project',
			'post_status'    => 'publish',
			'posts_per_page' => $limit,
			'orderby'        => array(
				'menu_order' => 'ASC',
				'date'       => 'DESC',
			),
			'fields'         => 'ids',
			'no_found_rows'  => true,
		)
	);
}

function byco_next_project( int $id ): int {
	$ids = byco_project_ids();
	$at  = array_search( $id, $ids, true );
	if ( false === $at || count( $ids ) < 2 ) {
		return 0;
	}
	return (int) $ids[ ( $at + 1 ) % count( $ids ) ];
}

add_action(
	'add_meta_boxes',
	static function () {
		add_meta_box( 'byco-project', 'Project details', 'byco_project_box', 'byco_project', 'normal', 'high' );
	}
);

function byco_project_box( WP_Post $post ): void {
	$p = byco_project( $post->ID );
	wp_nonce_field( 'byco_project_' . $post->ID, 'byco_project_nonce' );
	$relation = byco_sanitize_relation( get_post_meta( $post->ID, '_byco_relation', true ) );
	?>
	<p>The summary under the title is the Excerpt. The large picture is the Desktop screenshot (featured image). Order comes from Order under Attributes, lowest first.</p>
	<p><label for="byco-relation"><strong>Whose site is it?</strong></label><br>
	<select id="byco-relation" name="byco_relation">
		<?php foreach ( byco_project_relations() as $key => $name ) : ?>
			<option value="<?php echo esc_attr( $key ); ?>" <?php selected( $relation, $key ); ?>><?php echo esc_html( $name ); ?></option>
		<?php endforeach; ?>
	</select></p>
	<p><label for="byco-url"><strong>Live address</strong></label><br><input class="large-text" type="url" id="byco-url" name="byco_url" value="<?php echo esc_attr( $p['url'] ); ?>" placeholder="https://"></p>
	<p><label for="byco-colour"><strong>Background colour</strong></label><br><input type="color" id="byco-colour" name="byco_colour" value="<?php echo esc_attr( $p['colour'] ); ?>"> Pick one that suits the client's site.</p>
	<?php
	foreach ( array(
		'mobile'   => 'Phone screenshot',
		'alt_shot' => 'Second desktop screenshot, shown below the cut (optional)',
	) as $key => $name ) :
		$image = $p[ $key ];
		?>
		<div class="byco-pick" style="margin:1em 0">
			<strong><?php echo esc_html( $name ); ?></strong><br>
			<span class="byco-pick__view"><?php echo $image ? wp_get_attachment_image( $image, 'thumbnail' ) : ''; ?></span><br>
			<input type="hidden" name="byco_<?php echo esc_attr( $key ); ?>" value="<?php echo esc_attr( (string) $image ); ?>">
			<button type="button" class="button byco-pick__set">Choose image</button>
			<button type="button" class="button-link byco-pick__clear">Remove</button>
		</div>
		<?php
	endforeach;
}

add_action(
	'save_post_byco_project',
	static function ( int $post_id ) {
		$nonce = isset( $_POST['byco_project_nonce'] ) ? sanitize_text_field( wp_unslash( $_POST['byco_project_nonce'] ) ) : '';
		if ( ! wp_verify_nonce( $nonce, 'byco_project_' . $post_id ) || ! current_user_can( 'edit_post', $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		update_post_meta( $post_id, '_byco_relation', byco_sanitize_relation( sanitize_key( wp_unslash( $_POST['byco_relation'] ?? '' ) ) ) );
		update_post_meta( $post_id, '_byco_url', esc_url_raw( wp_unslash( $_POST['byco_url'] ?? '' ), array( 'http', 'https' ) ) );
		update_post_meta( $post_id, '_byco_colour', (string) sanitize_hex_color( wp_unslash( $_POST['byco_colour'] ?? '' ) ) );
		update_post_meta( $post_id, '_byco_mobile', absint( $_POST['byco_mobile'] ?? 0 ) );
		update_post_meta( $post_id, '_byco_alt_shot', absint( $_POST['byco_alt_shot'] ?? 0 ) );
	}
);

add_action(
	'admin_enqueue_scripts',
	static function () {
		$screen = get_current_screen();
		if ( $screen && 'byco_project' === $screen->post_type && 'post' === $screen->base ) {
			wp_enqueue_media();
			wp_enqueue_script( 'byco-admin', BYCO_URL . 'assets/admin.js', array(), BYCO_VERSION, true );
		}
	}
);

add_action(
	'pre_get_posts',
	static function ( WP_Query $q ) {
		if ( ! is_admin() && $q->is_main_query() && $q->is_post_type_archive( 'byco_project' ) ) {
			$q->set( 'orderby', array( 'menu_order' => 'ASC', 'date' => 'DESC' ) );
			$q->set( 'posts_per_page', 50 );
		}
	}
);
