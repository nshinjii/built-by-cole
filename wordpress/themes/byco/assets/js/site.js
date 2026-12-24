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
		document.querySelectorAll( '.enquiry, .site-footer, .hero' ).forEach( ( el ) => watch.observe( el ) );
	}

	// Stop double sends.
	document.querySelectorAll( '.enquiry' ).forEach( ( form ) => {
		form.addEventListener( 'submit', () => {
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
