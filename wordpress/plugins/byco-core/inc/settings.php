<?php
/**
 * Business details and prices. One place to edit them: Settings > Byco.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

/** Defaults are the figures published on byco.dev in December 2026. */
function byco_defaults(): array {
	return array(
		'email'         => 'hello@byco.dev',
		'notify'        => '',
		'phone'         => '07865 606629',
		'phone_intl'    => '447865606629',
		'instagram'     => 'https://www.instagram.com/builtbycolewales',
		'tiktok'        => 'https://www.tiktok.com/@builtbycolewales',
		'youtube'       => 'https://www.youtube.com/@builtbycolewales',
		'offer_on'      => '1',
		'offer_text'    => 'My next 5 clients get their first 3 months of hosting and updates free.',
		'chat_on'       => '1',
		'google_verify' => "google40c8d48fa863497b.html\ngoogle8729a245990f24ab.html",
		'plans'         => array(
			'starter'  => array(
				'name'    => 'Starter',
				'size'    => 'One page',
				'who'     => 'For trades, cleaners, barbers, tutors and anyone who just needs to be found.',
				'setup'   => 149,
				'monthly' => 15,
				'yearly'  => 299,
				'renew'   => 150,
				'days'    => 3,
				'rev'     => 2,
				'hours'   => 1,
				'pick'    => '',
				'items'   => "One-page website\nYour services and prices\nOpening hours and Google Map\nCall, WhatsApp and email buttons",
			),
			'business' => array(
				'name'    => 'Business',
				'size'    => 'Up to 5 pages',
				'who'     => 'For salons, cafés, gyms, coaches and growing local businesses.',
				'setup'   => 249,
				'monthly' => 29,
				'yearly'  => 539,
				'renew'   => 290,
				'days'    => 10,
				'rev'     => 2,
				'hours'   => 2,
				'pick'    => '1',
				'items'   => "Up to 5 pages\nBooking or quote button\nGallery or reviews page\nLocal SEO so nearby customers find you\nYour own domain set up",
			),
			'pro'      => array(
				'name'    => 'Pro',
				'size'    => 'Up to 10 pages',
				'who'     => 'For established businesses that want everything.',
				'setup'   => 399,
				'monthly' => 49,
				'yearly'  => 889,
				'renew'   => 490,
				'days'    => 18,
				'rev'     => 3,
				'hours'   => 4,
				'pick'    => '',
				'items'   => "Everything in Business\nUp to 10 pages\nBooking request form that goes straight to your email\nBlog or news section\nGoogle Business profile help\nMonthly visitor stats",
			),
		),
	);
}

function byco_settings(): array {
	$saved    = get_option( 'byco_settings', array() );
	$saved    = is_array( $saved ) ? $saved : array();
	$defaults = byco_defaults();
	$out      = array_merge( $defaults, $saved );
	foreach ( $defaults['plans'] as $key => $plan ) {
		$out['plans'][ $key ] = array_merge( $plan, (array) ( $saved['plans'][ $key ] ?? array() ) );
	}
	return $out;
}

function byco_setting( string $key ) {
	return byco_settings()[ $key ] ?? '';
}

/** Where enquiries are emailed. Private: never print this on a public page. */
function byco_enquiry_email(): string {
	return byco_setting( 'notify' ) ? byco_setting( 'notify' ) : byco_setting( 'email' );
}

function byco_whatsapp_url( string $message = 'Hi Cole, I\'d like to talk about a website.' ): string {
	return 'https://wa.me/' . preg_replace( '/\D/', '', (string) byco_setting( 'phone_intl' ) ) . '?text=' . rawurlencode( $message );
}

function byco_tel_url(): string {
	return 'tel:+' . preg_replace( '/\D/', '', (string) byco_setting( 'phone_intl' ) );
}

function byco_sanitize_settings( $input ): array {
	$input = is_array( $input ) ? $input : array();
	$d     = byco_defaults();
	$email = sanitize_email( $input['email'] ?? '' );
	$out   = array(
		'email'         => $email ? $email : $d['email'],
		'notify'        => sanitize_email( $input['notify'] ?? '' ),
		'phone'         => sanitize_text_field( $input['phone'] ?? '' ),
		'phone_intl'    => preg_replace( '/\D/', '', (string) ( $input['phone_intl'] ?? '' ) ),
		'instagram'     => esc_url_raw( $input['instagram'] ?? '', array( 'https' ) ),
		'tiktok'        => esc_url_raw( $input['tiktok'] ?? '', array( 'https' ) ),
		'youtube'       => esc_url_raw( $input['youtube'] ?? '', array( 'https' ) ),
		'offer_on'      => empty( $input['offer_on'] ) ? '' : '1',
		'offer_text'    => sanitize_text_field( $input['offer_text'] ?? '' ),
		'chat_on'       => empty( $input['chat_on'] ) ? '' : '1',
		'google_verify' => sanitize_textarea_field( $input['google_verify'] ?? '' ),
		'plans'         => array(),
	);
	foreach ( $d['plans'] as $key => $plan ) {
		$row = (array) ( $input['plans'][ $key ] ?? array() );
		foreach ( $plan as $field => $default ) {
			$value = $row[ $field ] ?? '';
			if ( is_int( $default ) ) {
				$out['plans'][ $key ][ $field ] = absint( $value );
			} elseif ( 'items' === $field ) {
				$out['plans'][ $key ][ $field ] = sanitize_textarea_field( $value );
			} else {
				$out['plans'][ $key ][ $field ] = sanitize_text_field( $value );
			}
		}
	}
	return $out;
}

add_action(
	'admin_init',
	static function () {
		register_setting( 'byco', 'byco_settings', array( 'sanitize_callback' => 'byco_sanitize_settings' ) );
	}
);

// Lets an administrator's connected tools read or change where enquiries go, without opening the dashboard.
add_action(
	'wp_abilities_api_init',
	static function () {
		wp_register_ability(
			'byco/set-enquiry-email',
			array(
				'label'               => 'Set enquiry email',
				'description'         => 'Sets the private address that enquiries are emailed to. The email shown on the site does not change. An empty address goes back to the one shown on the site.',
				'category'            => 'site',
				'input_schema'        => array(
					'type'                 => 'object',
					'properties'           => array( 'email' => array( 'type' => 'string' ) ),
					'required'             => array( 'email' ),
					'additionalProperties' => false,
				),
				'output_schema'       => array(
					'type'       => 'object',
					'properties' => array( 'email' => array( 'type' => 'string' ) ),
				),
				'permission_callback' => static fn() => current_user_can( 'manage_options' ),
				'execute_callback'    => static function ( $input ) {
					$email = trim( $input['email'] );
					if ( '' !== $email && ! is_email( $email ) ) {
						return new WP_Error( 'byco_bad_email', 'That is not a full email address.' );
					}
					update_option( 'byco_settings', byco_sanitize_settings( array( 'notify' => $email ) + byco_settings() ) );
					return array( 'email' => byco_enquiry_email() );
				},
				'meta'                => array(
					'annotations' => array( 'readonly' => false, 'destructive' => false, 'idempotent' => true ),
					'public'      => true,
				),
			)
		);
	}
);

add_action(
	'admin_menu',
	static function () {
		add_options_page( 'Byco', 'Byco', 'manage_options', 'byco', 'byco_settings_page' );
	}
);

function byco_settings_page(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$s     = byco_settings();
	$text  = array(
		'email'      => 'Email shown on the site',
		'notify'     => 'Send enquiries to (private, leave empty to use the one above)',
		'phone'      => 'Phone, as shown',
		'phone_intl' => 'Phone with country code, digits only',
		'instagram'  => 'Instagram link',
		'tiktok'     => 'TikTok link',
		'youtube'    => 'YouTube link',
	);
	$label = array(
		'name'    => 'Name',
		'size'    => 'Size',
		'who'     => 'Who it is for',
		'setup'   => 'Setup, £',
		'monthly' => 'Monthly, £',
		'yearly'  => 'First year paid at once, £',
		'renew'   => 'Each year after, £',
		'days'    => 'Ready in about, days',
		'rev'     => 'Revisions',
		'hours'   => 'Update hours a month',
	);
	?>
	<div class="wrap">
		<h1>Byco</h1>
		<form method="post" action="options.php">
			<?php settings_fields( 'byco' ); ?>
			<h2>Contact details</h2>
			<table class="form-table" role="presentation">
				<?php foreach ( $text as $key => $name ) : ?>
					<tr>
						<th scope="row"><label for="byco-<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $name ); ?></label></th>
						<td><input class="regular-text" id="byco-<?php echo esc_attr( $key ); ?>" name="byco_settings[<?php echo esc_attr( $key ); ?>]" value="<?php echo esc_attr( $s[ $key ] ); ?>"></td>
					</tr>
				<?php endforeach; ?>
			</table>
			<h2>Launch offer</h2>
			<p><label><input type="checkbox" name="byco_settings[offer_on]" value="1" <?php checked( $s['offer_on'], '1' ); ?>> Show the offer on the site</label></p>
			<p><label for="byco-offer">Offer text</label><br><input class="large-text" id="byco-offer" name="byco_settings[offer_text]" value="<?php echo esc_attr( $s['offer_text'] ); ?>"></p>
			<h2>Chat box</h2>
			<p><label><input type="checkbox" name="byco_settings[chat_on]" value="1" <?php checked( $s['chat_on'], '1' ); ?>> Show the chat box on the site</label></p>
			<p>Add or change what it says under Chat replies.</p>
			<?php foreach ( $s['plans'] as $key => $plan ) : ?>
				<h2><?php echo esc_html( $plan['name'] ); ?> plan</h2>
				<table class="form-table" role="presentation">
					<?php foreach ( $label as $field => $name ) : ?>
						<tr>
							<th scope="row"><label for="byco-<?php echo esc_attr( "$key-$field" ); ?>"><?php echo esc_html( $name ); ?></label></th>
							<td><input class="regular-text" id="byco-<?php echo esc_attr( "$key-$field" ); ?>" name="byco_settings[plans][<?php echo esc_attr( $key ); ?>][<?php echo esc_attr( $field ); ?>]" value="<?php echo esc_attr( (string) $plan[ $field ] ); ?>"></td>
						</tr>
					<?php endforeach; ?>
					<tr>
						<th scope="row"><label for="byco-<?php echo esc_attr( $key ); ?>-items">What's included, one per line</label></th>
						<td><textarea class="large-text" rows="6" id="byco-<?php echo esc_attr( $key ); ?>-items" name="byco_settings[plans][<?php echo esc_attr( $key ); ?>][items]"><?php echo esc_textarea( $plan['items'] ); ?></textarea>
						<label><input type="checkbox" name="byco_settings[plans][<?php echo esc_attr( $key ); ?>][pick]" value="1" <?php checked( $plan['pick'], '1' ); ?>> Mark as my pick</label></td>
					</tr>
				</table>
			<?php endforeach; ?>
			<h2>Google Search Console</h2>
			<p><label for="byco-verify">Verification file names, one per line. These keep byco.dev verified after the move.</label><br>
			<textarea class="large-text" rows="3" id="byco-verify" name="byco_settings[google_verify]"><?php echo esc_textarea( $s['google_verify'] ); ?></textarea></p>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}
