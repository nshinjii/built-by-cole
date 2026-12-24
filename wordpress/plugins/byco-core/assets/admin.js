// Image pickers in the Project details box.
document.addEventListener( 'click', ( event ) => {
	const box = event.target.closest( '.byco-pick' );
	if ( ! box ) return;
	const input = box.querySelector( 'input[type=hidden]' );
	const view = box.querySelector( '.byco-pick__view' );
	if ( event.target.matches( '.byco-pick__clear' ) ) {
		input.value = '';
		view.replaceChildren();
	}
	if ( event.target.matches( '.byco-pick__set' ) ) {
		const frame = wp.media( { title: 'Choose image', library: { type: 'image' }, multiple: false } );
		frame.on( 'select', () => {
			const image = frame.state().get( 'selection' ).first().toJSON();
			const img = document.createElement( 'img' );
			img.src = image.sizes?.thumbnail?.url || image.url;
			img.alt = '';
			input.value = image.id;
			view.replaceChildren( img );
		} );
		frame.open();
	}
} );
