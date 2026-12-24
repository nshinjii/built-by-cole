// Small helpers. The site works without this file.
( () => {
	// After a form error, move to the message so nobody has to hunt for it.
	window.addEventListener( 'load', () => setTimeout( () => document.querySelector( '[data-focus]' )?.focus() ) );

	// Hide the phone contact bar while the form or footer is on screen.
	const bar = document.querySelector( '[data-contact-bar]' );
	if ( bar && 'IntersectionObserver' in window ) {
		const seen = new Set();
		const watch = new IntersectionObserver( ( entries ) => {
			entries.forEach( ( e ) => ( e.isIntersecting ? seen.add( e.target ) : seen.delete( e.target ) ) );
			bar.classList.toggle( 'is-hidden', seen.size > 0 );
		} );
		document.querySelectorAll( '.enquiry, .site-footer' ).forEach( ( el ) => watch.observe( el ) );
	}

	// Pointer play. Skipped for touch and for people who ask for less movement.
	if ( matchMedia( '(hover: hover) and (prefers-reduced-motion: no-preference)' ).matches ) {
		const word = document.querySelector( '.cut-heading' );
		word?.addEventListener( 'pointermove', ( e ) => {
			const r = word.getBoundingClientRect();
			word.style.setProperty( '--pull', ( ( e.clientX - r.left ) / r.width - 0.5 ).toFixed( 3 ) );
		} );
		word?.addEventListener( 'pointerleave', () => word.style.setProperty( '--pull', 0 ) );
		// Dark mode above the cut, light mode below: the cut follows the pointer.
		document.querySelectorAll( '.shot--two' ).forEach( ( shot ) => {
			const stage = shot.closest( '.stage' );
			shot.addEventListener( 'transitionend', ( e ) => e.propertyName === '--at' && stage.matches( ':hover' ) && shot.classList.add( 'is-live' ) );
			stage.addEventListener( 'pointermove', ( e ) => {
				const r = shot.getBoundingClientRect();
				const slope = ( ( e.clientX - r.left ) / r.width - 0.5 ) * 23;
				const at = ( ( e.clientY - r.top ) / r.height ) * 100 + slope;
				shot.style.setProperty( '--pointer', Math.max( -12, Math.min( 112, at ) ).toFixed( 1 ) + '%' );
			} );
			stage.addEventListener( 'pointerleave', () => shot.classList.remove( 'is-live' ) );
		} );
	}

	// Homepage form: one question at a time. Without this script it is a normal form.
	document.querySelectorAll( '.enquiry[data-steps]' ).forEach( ( form ) => {
		const fields = [ ...form.querySelectorAll( '.field' ) ];
		const send = form.querySelector( '[type=submit]' );
		const small = form.querySelector( '.enquiry__small' );
		const steps = [ [ fields[ 0 ] ], [ fields[ 1 ] ], [ fields[ 2 ], fields[ 3 ] ] ];
		const says = [ 'Pick the closest one. "Not sure yet" is fine.', 'Tell me a little about your business. A sentence is enough.', 'Add your name so I know who to reply to.', 'Add an email address or a full phone number so I can reply.' ];
		const bar = form.querySelector( '.enquiry__head' );
		bar.insertAdjacentHTML( 'beforeend', '<p class="enquiry__count" aria-live="polite"></p><div class="enquiry__bar" aria-hidden="true"><i></i></div>' );
		const go = document.createElement( 'div' );
		go.className = 'enquiry__go';
		go.innerHTML = '<button type="button" class="btn btn--line enquiry__back">Back</button><button type="button" class="btn enquiry__next">Next</button>';
		send.before( go );
		const [ back, next ] = go.children;
		go.append( send );
		let at = 0;
		const show = ( n, move ) => {
			at = n;
			steps.forEach( ( step, i ) => step.forEach( ( field ) => ( field.hidden = i !== n ) ) );
			back.hidden = 0 === n;
			next.hidden = n === steps.length - 1;
			send.hidden = small.hidden = n < steps.length - 1;
			bar.querySelector( '.enquiry__count' ).textContent = `Question ${ n + 1 } of ${ steps.length }`;
			form.style.setProperty( '--done', ( n + 1 ) / steps.length );
			if ( move ) ( steps[ n ][ 0 ].querySelector( 'input:checked, textarea' ) || steps[ n ][ 0 ].querySelector( 'input' ) ).focus();
		};
		const ok = () => {
			let first;
			steps[ at ].forEach( ( field ) => {
				const box = field.querySelector( 'input, textarea' );
				const text = box.value.trim();
				const reach = /^\S+@\S+\.\S+$/.test( text ) || ( /^[\d\s+().-]+$/.test( text ) && /^\d{10,15}$/.test( text.replace( /\D/g, '' ) ) );
				const full = 'radio' === box.type ? field.querySelector( ':checked' ) : 'byco_contact' === box.name ? reach : 'TEXTAREA' === box.tagName ? text.length > 2 : text;
				const holder = 'radio' === box.type ? field : box;
				field.querySelector( '.field__error' )?.remove();
				holder.toggleAttribute( 'aria-invalid', false );
				if ( full ) return;
				holder.setAttribute( 'aria-invalid', 'true' );
				field.insertAdjacentHTML( 'beforeend', '<p class="field__error" role="alert"></p>' );
				field.lastElementChild.textContent = says[ fields.indexOf( field ) ];
				first ||= box;
			} );
			first?.focus();
			return ! first;
		};
		next.addEventListener( 'click', () => ok() && show( at + 1, true ) );
		back.addEventListener( 'click', () => show( at - 1, true ) );
		form.addEventListener( 'submit', ( e ) => {
			if ( at < steps.length - 1 ) {
				e.preventDefault();
				next.click();
			} else if ( ! ok() ) {
				e.preventDefault();
			}
		} );
		form.addEventListener( 'keydown', ( e ) => {
			if ( 'Enter' === e.key && 'radio' === e.target.type ) {
				e.preventDefault();
				next.click();
			}
		} );
		// Once a gap is filled in, take its message away.
		form.addEventListener( 'input', ( e ) => {
			const field = e.target.closest( '.field' );
			field?.querySelector( '.field__error' )?.remove();
			field?.removeAttribute( 'aria-invalid' );
			e.target.removeAttribute( 'aria-invalid' );
		} );
		form.classList.add( 'is-steps' );
		show( 0 );
	} );

	// Stop double sends.
	document.querySelectorAll( '.enquiry' ).forEach( ( form ) => {
		form.addEventListener( 'submit', ( e ) => {
			if ( e.defaultPrevented ) return;
			const button = form.querySelector( '[type=submit]' );
			setTimeout( () => {
				button.disabled = true;
				button.textContent = 'Sending';
			} );
		} );
	} );
	window.addEventListener( 'pageshow', ( e ) => {
		if ( e.persisted ) document.querySelectorAll( '.enquiry [type=submit]' ).forEach( ( b ) => {
			b.disabled = false;
			b.textContent = 'Send and get my price';
		} );
	} );
} )();
