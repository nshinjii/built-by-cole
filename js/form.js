// The enquiry form. Web3Forms (web3forms.com) emails each enquiry to Cole.
// Without this file the form still sends, just without the friendlier messages.
( () => {
	const NEEDS = { website: 'A new website', redesign: 'A better version of my current site', videos: 'Short videos', both: 'A website and videos', 'not-sure': 'Not sure yet' };
	// Links can carry a choice into the form: /contact/?need=pro. The second part is the option it ticks.
	const TOPICS = {
		starter: [ 'Starter website plan', 'website' ],
		business: [ 'Business website plan', 'website' ],
		pro: [ 'Pro website plan', 'website' ],
		custom: [ 'Custom website', 'website' ],
		care: [ 'Priority Care', 'not-sure' ],
		'one-video': [ 'One video', 'videos' ],
		'video-pack': [ '4 videos a month', 'videos' ],
		'launch-video': [ 'Website with a launch video', 'both' ],
		thumbnails: [ 'Thumbnails', 'not-sure' ],
	};
	// Names used by links to the old site.
	const OLD = { 'short-video': 'videos' };
	const WORK = { sg0hann: 'sg0hann', 'nshinji-media': 'nshinji media' };
	const WHATSAPP = 'https://wa.me/447865606629?text=';
	const has = ( list, key ) => Object.prototype.hasOwnProperty.call( list, key );
	const slug = ( text ) => ( text || '' ).toLowerCase().trim().replace( /[^a-z0-9]+/g, '-' );

	const make = ( tag, attrs, text ) => {
		const node = document.createElement( tag );
		Object.entries( attrs ).forEach( ( [ k, v ] ) => node.setAttribute( k, v ) );
		if ( text ) node.textContent = text;
		return node;
	};

	const check = ( v ) => {
		const errors = {};
		const digits = v.contact.replace( /\D/g, '' ).length;
		const phone = /^[\d\s+().-]+$/.test( v.contact ) && digits >= 10 && digits <= 15;
		if ( ! v.name ) errors.name = 'Add your name so I know who to reply to.';
		if ( ! isEmail( v.contact ) && ! phone ) errors.contact = 'Add an email address or a full phone number so I can reply.';
		if ( ! has( NEEDS, v.need ) ) errors.need = 'Choose what you need. "Not sure yet" is fine.';
		if ( v.message.length < 3 ) errors.message = 'Tell me a little about your business. A sentence is enough.';
		return errors;
	};
	const isEmail = ( text ) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@.,;<>]{2,}$/.test( text );

	document.querySelectorAll( '.enquiry' ).forEach( ( form ) => {
		const button = form.querySelector( '[type=submit]' );
		const label = button.textContent;
		form.noValidate = true; // The messages below replace the browser's own.
		const params = new URLSearchParams( location.search );
		const asked = slug( params.get( 'need' ) );
		const need = has( OLD, asked ) ? OLD[ asked ] : asked;
		const topic = has( TOPICS, need ) ? TOPICS[ need ] : null;
		const liked = has( WORK, slug( params.get( 'like' ) ) ) ? WORK[ slug( params.get( 'like' ) ) ] : '';
		const tick = topic ? topic[ 1 ] : need;
		if ( has( NEEDS, tick ) ) form.querySelector( `[name=need][value=${ tick }]` ).checked = true;
		if ( topic || liked ) {
			const line = make( 'p', { class: 'enquiry__topic' }, topic ? 'You picked: ' : 'You liked: ' );
			line.append( make( 'strong', {}, topic ? topic[ 0 ] : liked ) );
			form.prepend( line );
		}

		const clear = () => {
			form.querySelector( '.enquiry__notice' )?.remove();
			form.querySelectorAll( '.field__error' ).forEach( ( p ) => p.remove() );
			form.querySelectorAll( '[aria-invalid]' ).forEach( ( el ) => {
				el.removeAttribute( 'aria-invalid' );
				const hint = `byco-${ el.name }-hint`;
				if ( document.getElementById( hint ) ) el.setAttribute( 'aria-describedby', hint );
				else el.removeAttribute( 'aria-describedby' );
			} );
		};
		const notice = ( text, whatsapp ) => {
			const box = make( 'div', { class: 'enquiry__notice', role: 'alert', tabindex: '-1' } );
			box.append( make( 'p', {}, text ) );
			if ( whatsapp ) {
				const p = make( 'p', {} );
				p.append( make( 'a', { href: whatsapp }, 'Send it on WhatsApp' ) );
				box.append( p );
			}
			form.prepend( box );
			box.focus();
		};
		const mark = ( name, text ) => {
			const id = `byco-${ name }-error`;
			const field = name === 'need' ? form.querySelector( 'fieldset' ) : form.elements[ name ];
			field.setAttribute( 'aria-invalid', 'true' );
			field.setAttribute( 'aria-describedby', [ field.getAttribute( 'aria-describedby' ), id ].filter( Boolean ).join( ' ' ) );
			( name === 'need' ? field : field.closest( '.field' ) ).append( make( 'p', { class: 'field__error', id }, text ) );
		};
		const busy = ( on ) => {
			button.disabled = on;
			button.textContent = on ? 'Sending' : label;
		};

		form.addEventListener( 'submit', async ( e ) => {
			e.preventDefault();
			if ( button.disabled ) return;
			clear();
			const data = new FormData( form );
			const v = Object.fromEntries( [ 'name', 'contact', 'need', 'message' ].map( ( k ) => [ k, ( data.get( k ) || '' ).trim() ] ) );
			const errors = check( v );
			if ( Object.keys( errors ).length ) {
				Object.entries( errors ).forEach( ( [ k, text ] ) => mark( k, text ) );
				notice( 'Nothing has been sent yet. Fix the fields marked below and send it again.' );
				return;
			}
			const send = {
				access_key: data.get( 'access_key' ),
				subject: `New enquiry from ${ v.name }`,
				from_name: 'byco.dev',
				botcheck: data.get( 'botcheck' ) ? 'on' : '',
				name: v.name,
				// Web3Forms uses "email" as the address to reply to.
				[ isEmail( v.contact ) ? 'email' : 'phone' ]: v.contact,
				needs: NEEDS[ v.need ],
			};
			if ( topic ) send.picked = topic[ 0 ];
			if ( liked ) send.liked = liked;
			send.message = v.message;

			busy( true );
			const stop = new AbortController();
			const timer = setTimeout( () => stop.abort(), 20000 );
			try {
				const res = await fetch( form.action, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
					body: JSON.stringify( send ),
					signal: stop.signal,
				} );
				const answer = await res.json();
				if ( ! res.ok || answer.success !== true ) throw new Error( answer.message );
				location.href = '/thanks/';
			} catch {
				busy( false );
				const text = [ `Hi Cole, I'm ${ v.name }.`, topic && `I picked: ${ topic[ 0 ] }.`, v.message ].filter( Boolean ).join( ' ' );
				notice( 'Your message did not send. Send it to me on WhatsApp instead.', WHATSAPP + encodeURIComponent( text ) );
			} finally {
				clearTimeout( timer );
			}
		} );
		window.addEventListener( 'pageshow', ( e ) => e.persisted && busy( false ) );
	} );
} )();
