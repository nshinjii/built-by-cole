/* Editor previews for the Byco blocks. They render on the server, so this only shows the result and any options. */
( ( { blocks, element, blockEditor, components, serverSideRender } ) => {
	const el = element.createElement;
	const text = ( key, label ) => ( { key, label, type: 'text' } );
	const options = {
		'cut-heading': [ text( 'line1', 'First line' ), text( 'line2', 'Second line' ) ],
		projects: [ { key: 'limit', label: 'How many projects (0 shows all)', type: 'number' }, { key: 'level', label: 'Heading level (2 or 3)', type: 'number' } ],
		'enquiry-form': [ { key: 'steps', label: 'Ask one question at a time', type: 'toggle' } ],
		plans: [ { key: 'detail', label: 'Show everything that is included', type: 'toggle' } ],
	};
	const titles = {
		logo: 'Byco logo', 'cut-heading': 'Cut heading', projects: 'Project showcase', 'project-header': 'Project header',
		'project-footer': 'Project next steps', plans: 'Website plans', offer: 'Launch offer', contact: 'Contact links',
		'contact-bar': 'Phone contact bar', 'enquiry-form': 'Enquiry form',
	};
	const templateOnly = [ 'project-header', 'project-footer', 'contact-bar' ];
	Object.entries( titles ).forEach( ( [ name, title ] ) => {
		const id = 'byco/' + name;
		blocks.registerBlockType( id, {
			apiVersion: 3,
			title,
			category: 'widgets',
			edit: ( { attributes, setAttributes } ) => {
				const controls = ( options[ name ] || [] ).map( ( o ) =>
					o.type === 'toggle'
						? el( components.ToggleControl, { key: o.key, label: o.label, checked: !! attributes[ o.key ], onChange: ( v ) => setAttributes( { [ o.key ]: v } ), __nextHasNoMarginBottom: true } )
						: el( components.TextControl, { key: o.key, label: o.label, type: o.type, value: attributes[ o.key ], onChange: ( v ) => setAttributes( { [ o.key ]: o.type === 'number' ? Number( v ) : v } ), __nextHasNoMarginBottom: true, __next40pxDefaultSize: true } )
				);
				return el( 'div', blockEditor.useBlockProps(),
					controls.length ? el( blockEditor.InspectorControls, {}, el( components.PanelBody, { title: 'Options' }, controls ) ) : null,
					templateOnly.includes( name )
						? el( components.Placeholder, { label: title, instructions: 'Filled in from the project or from Settings > Byco.' } )
						: el( components.Disabled, {}, el( serverSideRender.ServerSideRender || serverSideRender, { block: id, attributes } ) )
				);
			},
			save: () => null,
		} );
	} );
} )( window.wp );
