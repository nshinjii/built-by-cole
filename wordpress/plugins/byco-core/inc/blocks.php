<?php
/**
 * Blocks that pull from projects and settings. All are rendered on the server.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'init',
	static function () {
		wp_register_script( 'byco-editor', BYCO_URL . 'assets/editor.js', array( 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-server-side-render' ), BYCO_VERSION, true );
		$string = static fn( string $default = '' ) => array(
			'type'    => 'string',
			'default' => $default,
		);
		$blocks = array(
			'logo'           => array( 'Byco logo', array() ),
			'cut-heading'    => array(
				'Cut heading',
				array(
					'line1' => $string( 'Your website,' ),
					'line2' => $string( 'sorted.' ),
				),
			),
			'projects'       => array( 'Project showcase', array( 'limit' => array( 'type' => 'number', 'default' => 0 ), 'level' => array( 'type' => 'number', 'default' => 2 ) ) ),
			'project-header' => array( 'Project header', array() ),
			'project-footer' => array( 'Project next steps', array() ),
			'plans'          => array( 'Website plans', array( 'detail' => array( 'type' => 'boolean', 'default' => true ) ) ),
			'offer'          => array( 'Launch offer', array() ),
			'contact'        => array( 'Contact links', array() ),
			'contact-bar'    => array( 'Phone contact bar', array() ),
			'enquiry-form'   => array( 'Enquiry form', array( 'steps' => array( 'type' => 'boolean', 'default' => false ) ) ),
		);
		foreach ( $blocks as $name => $block ) {
			register_block_type(
				'byco/' . $name,
				array(
					'api_version'     => 3,
					'title'           => $block[0],
					'category'        => 'widgets',
					'attributes'      => $block[1],
					'uses_context'    => array( 'postId' ),
					'editor_script'   => 'byco-editor',
					'supports'        => array( 'html' => false ),
					'render_callback' => 'byco_block_' . str_replace( '-', '_', $name ),
				)
			);
		}
	},
	20
);

/** The sliced B. Path data is the existing Byco logo. */
function byco_mark(): string {
	static $n = 0;
	++$n;
	$d = 'M16 10H33C41 10 45.5 14 45.5 20.5 45.5 24.8 43.3 27.8 39.8 29.2 44.6 30.4 48 34.2 48 39.6 48 47 42.8 52 34 52H16ZM24.5 17V26.4H32C35.2 26.4 37 24.7 37 21.7 37 18.7 35.2 17 32 17ZM24.5 33V45H33C37.2 45 39.4 42.9 39.4 39 39.4 35.1 37.2 33 33 33Z';
	return '<svg class="mark" viewBox="15 9 35 44" aria-hidden="true" focusable="false"><clipPath id="bt' . $n . '"><path d="M0 0H64V25.4L0 34.6Z"/></clipPath><clipPath id="bb' . $n . '"><path d="M0 36.4L64 27.2V64H0Z"/></clipPath><g fill="currentColor" fill-rule="evenodd"><path clip-path="url(#bt' . $n . ')" transform="translate(2.2 0)" d="' . $d . '"/><path clip-path="url(#bb' . $n . ')" d="' . $d . '"/></g></svg>';
}

function byco_block_logo(): string {
	return '<a class="logo" href="' . esc_url( home_url( '/' ) ) . '" aria-label="Byco, home">' . byco_mark() . '<span aria-hidden="true">yco</span></a>';
}

function byco_block_cut_heading( array $a ): string {
	$one  = esc_html( $a['line1'] );
	$two  = esc_html( $a['line2'] );
	return '<h1 class="cut-heading"><span class="screen-reader-text">' . "$one $two" . '</span><span class="cut-heading__line" aria-hidden="true">' . $one . '</span><span class="cut-heading__cut" aria-hidden="true">' . str_repeat( '<span class="cut-heading__slice">' . $two . '</span>', 2 ) . '</span></h1>';
}

/**
 * The desktop screenshot, cut along the logo's line.
 * With a second screenshot the part below the cut shows that one instead.
 */
function byco_cut_shot( array $p, bool $first = false ): string {
	if ( ! $p['desktop'] ) {
		return '';
	}
	$attr = array(
		'sizes'   => '(min-width: 1250px) 740px, (min-width: 900px) 58vw, 88vw',
		'loading' => $first ? 'eager' : 'lazy',
	);
	if ( $first ) {
		$attr['fetchpriority'] = 'high';
	}
	$top    = wp_get_attachment_image( $p['desktop'], 'full', false, $attr );
	$lower  = $p['alt_shot'] ? $p['alt_shot'] : $p['desktop'];
	$extra  = $p['alt_shot'] ? array() : array( 'alt' => '' );
	unset( $attr['fetchpriority'] );
	$bottom = wp_get_attachment_image( $lower, 'full', false, $attr + $extra );
	$class  = $p['alt_shot'] ? 'shot shot--two' : 'shot';
	return '<div class="' . $class . '"><div class="shot__top">' . $top . '</div><div class="shot__bottom">' . $bottom . '</div></div>';
}

function byco_phone_shot( array $p, bool $first = false ): string {
	if ( ! $p['mobile'] ) {
		return '';
	}
	return '<div class="phone">' . wp_get_attachment_image( $p['mobile'], 'full', false, array( 'sizes' => '(min-width: 900px) 180px, 27vw', 'loading' => $first ? 'eager' : 'lazy' ) ) . '</div>';
}

function byco_stage_style( array $p ): string {
	return 'style="--stage:' . esc_attr( $p['colour'] ) . ';--stage-ink:' . esc_attr( $p['ink'] ) . '"';
}

function byco_block_projects( array $a ): string {
	$ids = byco_project_ids( $a['limit'] > 0 ? (int) $a['limit'] : -1 );
	if ( ! $ids ) {
		return '';
	}
	$tag = 3 === (int) $a['level'] ? 'h3' : 'h2';
	$out = '<div class="stages alignfull">';
	foreach ( $ids as $i => $id ) {
		$p    = byco_project( $id );
		$out .= '<article class="stage" ' . byco_stage_style( $p ) . '><div class="stage__in">';
		$out .= '<header class="stage__head"><' . $tag . ' class="stage__name"><a href="' . esc_url( $p['link'] ) . '">' . esc_html( $p['title'] ) . '</a></' . $tag . '>';
		$out .= '<div class="stage__about"><p class="stage__kind">' . esc_html( $p['relation'] ) . '</p><p>' . esc_html( $p['summary'] ) . '</p><p class="stage__more" aria-hidden="true">See how it was made</p></div></header>';
		$out .= '<div class="stage__shots" style="view-transition-name:shot-' . (int) $id . '">' . byco_cut_shot( $p, 0 === $i ) . byco_phone_shot( $p ) . '</div>';
		$out .= '</div></article>';
	}
	return $out . '</div>';
}

function byco_context_project( $block ): ?array {
	$id = (int) ( $block->context['postId'] ?? get_the_ID() );
	return $id && 'byco_project' === get_post_type( $id ) ? byco_project( $id ) : null;
}

function byco_block_project_header( array $a, string $content, $block ): string {
	$p = byco_context_project( $block );
	if ( ! $p ) {
		return '';
	}
	$out  = '<header class="stage stage--open alignfull" ' . byco_stage_style( $p ) . '><div class="stage__in">';
	$out .= '<div class="case-top"><h1 class="stage__name">' . esc_html( $p['title'] ) . '</h1><p class="case-lead">' . esc_html( $p['summary'] ) . '</p></div>';
	$out .= '<div class="stage__shots" style="view-transition-name:shot-' . (int) $p['id'] . '">' . byco_cut_shot( $p, true ) . byco_phone_shot( $p, true ) . '</div>';
	$out .= '<dl class="case-facts"><div><dt>Project</dt><dd>' . esc_html( $p['relation'] ) . '</dd></div>';
	if ( $p['services'] ) {
		$out .= '<div><dt>What I did</dt><dd>' . esc_html( implode( ', ', $p['services'] ) ) . '</dd></div>';
	}
	if ( $p['url'] ) {
		$out .= '<div><dt>See it live</dt><dd><a href="' . esc_url( $p['url'] ) . '" rel="noopener">' . esc_html( (string) wp_parse_url( $p['url'], PHP_URL_HOST ) ) . '</a></dd></div>';
	}
	return $out . '</dl></div></header>';
}

function byco_block_project_footer( array $a, string $content, $block ): string {
	$p = byco_context_project( $block );
	if ( ! $p ) {
		return '';
	}
	$ask  = add_query_arg( 'like', get_post_field( 'post_name', $p['id'] ), home_url( '/contact/' ) );
	$out  = '<section class="case-ask"><h2>Want something like this for your business?</h2><p>Tell me what you do and I\'ll send you a fixed price within 24 hours. You don\'t pay anything until you say yes.</p>';
	$out .= '<p class="actions"><a class="btn" href="' . esc_url( $ask ) . '">Discuss your project</a> <a class="btn btn--line" href="' . esc_url( byco_whatsapp_url( 'Hi Cole, I liked the ' . $p['title'] . ' site and I\'d like something similar.' ) ) . '">WhatsApp me</a></p></section>';
	$next = byco_next_project( $p['id'] );
	if ( $next ) {
		$n    = byco_project( $next );
		$out .= '<a class="next-project alignfull" ' . byco_stage_style( $n ) . ' href="' . esc_url( $n['link'] ) . '"><span class="next-project__in"><span class="next-project__text"><span class="next-project__label">Next project</span><span class="next-project__name">' . esc_html( $n['title'] ) . '</span></span>';
		$out .= '<span class="next-project__shot">' . wp_get_attachment_image( $n['desktop'], 'large', false, array( 'alt' => '', 'sizes' => '(min-width: 900px) 45vw, 90vw' ) ) . '</span></span></a>';
	}
	return $out;
}

function byco_money( int $n ): string {
	return '£' . number_format_i18n( $n );
}

function byco_block_plans( array $a ): string {
	$out = '<div class="plans alignwide' . ( $a['detail'] ? '' : ' plans--short' ) . '">';
	foreach ( byco_setting( 'plans' ) as $key => $p ) {
		$items = array_filter( array_map( 'trim', explode( "\n", $p['items'] ) ) );
		$out  .= '<section class="plan' . ( $p['pick'] ? ' plan--pick' : '' ) . '" aria-labelledby="plan-' . esc_attr( $key ) . '">';
		$out  .= '<h3 id="plan-' . esc_attr( $key ) . '">' . esc_html( $p['name'] ) . '</h3><p class="plan__size">' . esc_html( $p['size'] ) . ( $p['pick'] ? '. My pick for most businesses.' : '.' ) . '</p>';
		$out  .= '<p class="plan__price"><strong>' . esc_html( byco_money( $p['monthly'] ) ) . '</strong> a month</p><p class="plan__setup">plus ' . esc_html( byco_money( $p['setup'] ) ) . ' to build it</p>';
		$out  .= '<p class="plan__who">' . esc_html( $p['who'] ) . '</p>';
		if ( $a['detail'] ) {
			$out .= '<ul>';
			foreach ( $items as $item ) {
				$out .= '<li>' . esc_html( $item ) . '</li>';
			}
			$out .= '</ul><dl><div><dt>Ready in about</dt><dd>' . (int) $p['days'] . ' days</dd></div><div><dt>Rounds of changes before launch</dt><dd>' . (int) $p['rev'] . '</dd></div><div><dt>Updates each month</dt><dd>' . esc_html( sprintf( _n( '%d hour', '%d hours', $p['hours'], 'byco' ), $p['hours'] ) ) . '</dd></div>';
			$out .= '<div><dt>Or pay for the first year</dt><dd>' . esc_html( byco_money( $p['yearly'] ) ) . ', build included. Then ' . esc_html( byco_money( $p['renew'] ) ) . ' a year.</dd></div></dl>';
		}
		$out .= '<p class="plan__go"><a class="btn' . ( $p['pick'] ? '' : ' btn--line' ) . '" href="' . esc_url( home_url( '/contact/?need=' . $key ) ) . '">Get a quote<span class="screen-reader-text"> for the ' . esc_html( $p['name'] ) . ' plan</span></a></p></section>';
	}
	return $out . '</div>';
}

function byco_block_offer(): string {
	if ( ! byco_setting( 'offer_on' ) || ! byco_setting( 'offer_text' ) ) {
		return '';
	}
	return '<p class="offer"><strong>Launch offer.</strong> ' . esc_html( byco_setting( 'offer_text' ) ) . '</p>';
}

function byco_block_contact(): string {
	$rows = array(
		array( 'WhatsApp', byco_whatsapp_url(), 'Message me' ),
		array( 'Call', byco_tel_url(), byco_setting( 'phone' ) ),
		array( 'Email', 'mailto:' . byco_setting( 'email' ), byco_setting( 'email' ) ),
	);
	$out  = '';
	foreach ( $rows as $i => $row ) {
		$label = 0 === $i ? ' aria-label="Message me on WhatsApp"' : '';
		$out  .= '<li><span>' . esc_html( $row[0] ) . '</span><a href="' . esc_url( $row[1] ) . '"' . $label . '>' . esc_html( $row[2] ) . '</a></li>';
	}
	return '<ul class="contact-links">' . $out . '</ul>';
}

function byco_block_contact_bar(): string {
	if ( is_page( array( 'contact', 'thanks' ) ) ) {
		return '';
	}
	return '<div class="contact-bar" data-contact-bar><a href="' . esc_url( byco_whatsapp_url() ) . '">WhatsApp</a><a class="contact-bar__main" href="' . esc_url( home_url( '/contact/' ) ) . '">Get a quote</a></div>';
}

function byco_block_enquiry_form( array $a = array() ): string {
	$s   = byco_form_state();
	$v   = $s['values'];
	$err = $s['errors'];
	$bad = static function ( string $field, string $describe = '' ) use ( $err ): string {
		$ids = trim( $describe . ( isset( $err[ $field ] ) ? " byco-$field-error" : '' ) );
		return ( isset( $err[ $field ] ) ? ' aria-invalid="true"' : '' ) . ( $ids ? ' aria-describedby="' . esc_attr( $ids ) . '"' : '' );
	};
	$msg = static fn( string $field ): string => isset( $err[ $field ] ) ? '<p class="field__error" id="byco-' . $field . '-error">' . esc_html( $err[ $field ] ) . '</p>' : '';

	ob_start();
	?>
	<form class="enquiry" id="enquiry"<?php echo empty( $a['steps'] ) ? '' : ' data-steps'; ?> method="post" action="<?php echo esc_url( home_url( '/contact/#enquiry' ) ); ?>" novalidate>
		<?php if ( $s['notice'] ) : ?>
			<div class="enquiry__notice" role="alert" tabindex="-1" data-focus><p><?php echo esc_html( $s['notice'] ); ?></p>
			<?php if ( ! $err ) : ?>
				<p><a href="<?php echo esc_url( byco_whatsapp_url( "Hi Cole, I'm {$v['name']}. {$v['message']}" ) ); ?>">Send it on WhatsApp</a></p>
			<?php endif; ?></div>
		<?php endif; ?>
		<?php if ( ! empty( $a['steps'] ) ) : ?>
			<div class="enquiry__head"><h2>Get a fixed price</h2><p>Three quick questions. It's free, and I reply within 24 hours.</p></div>
		<?php endif; ?>
		<?php if ( $v['topic'] ) : ?>
			<p class="enquiry__topic">You picked: <strong><?php echo esc_html( byco_topics()[ $v['topic'] ] ); ?></strong></p>
		<?php elseif ( $v['like'] ) : ?>
			<p class="enquiry__topic">You liked: <strong><?php echo esc_html( $v['like'] ); ?></strong></p>
		<?php endif; ?>
		<fieldset class="field"<?php echo $bad( 'need' ); // phpcs:ignore ?>>
			<legend>What do you need?</legend>
			<div class="choices">
				<?php foreach ( byco_needs() as $key => $label ) : ?>
					<label><input type="radio" name="byco_need" value="<?php echo esc_attr( $key ); ?>" <?php checked( $v['need'], $key ); ?>><span><?php echo esc_html( $label ); ?></span></label>
				<?php endforeach; ?>
			</div>
			<?php echo $msg( 'need' ); // phpcs:ignore ?>
		</fieldset>
		<div class="field">
			<label for="byco-message">About your business</label>
			<textarea id="byco-message" name="byco_message" rows="4" maxlength="3000" required<?php echo $bad( 'message', 'byco-message-hint' ); // phpcs:ignore ?>><?php echo esc_textarea( $v['message'] ); ?></textarea>
			<p class="field__hint" id="byco-message-hint">What you do and where. Add a link if you already have a site.</p>
			<?php echo $msg( 'message' ); // phpcs:ignore ?>
		</div>
		<div class="field">
			<label for="byco-name">Your name</label>
			<input id="byco-name" name="byco_name" autocomplete="name" maxlength="100" required value="<?php echo esc_attr( $v['name'] ); ?>"<?php echo $bad( 'name' ); // phpcs:ignore ?>>
			<?php echo $msg( 'name' ); // phpcs:ignore ?>
		</div>
		<div class="field">
			<label for="byco-contact">Email or phone number</label>
			<input id="byco-contact" name="byco_contact" autocomplete="email" maxlength="200" required value="<?php echo esc_attr( $v['contact'] ); ?>"<?php echo $bad( 'contact', 'byco-contact-hint' ); // phpcs:ignore ?>>
			<p class="field__hint" id="byco-contact-hint">Whichever you'd rather I reply to.</p>
			<?php echo $msg( 'contact' ); // phpcs:ignore ?>
		</div>
		<div class="enquiry__trap" aria-hidden="true"><label>Leave this empty <input name="byco_website_confirm" tabindex="-1" autocomplete="off"></label></div>
		<input type="hidden" name="byco_topic" value="<?php echo esc_attr( $v['topic'] ); ?>">
		<input type="hidden" name="byco_like" value="<?php echo esc_attr( $v['like'] ); ?>">
		<input type="hidden" name="byco_enquiry" value="1">
		<input type="hidden" name="byco_nonce" value="<?php echo esc_attr( wp_create_nonce( 'byco_enquiry' ) ); ?>">
		<button class="btn" type="submit">Send and get my price</button>
		<p class="enquiry__small">I reply within 24 hours. Your details are only used to answer you. <a href="<?php echo esc_url( home_url( '/privacy/' ) ); ?>">Privacy</a></p>
	</form>
	<?php
	return (string) ob_get_clean();
}
