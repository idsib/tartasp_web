<script lang="ts">
	/**
	 * Cohesive SVG icon set for Tartas Paola.
	 *
	 * Navigation and dashboard icons support `filled` to render a soft duotone
	 * tint when active, while keeping crisp rounded strokes in both states.
	 */
	export type IconName =
		| 'home'
		| 'orders'
		| 'expenses'
		| 'calendar'
		| 'cupcake'
		| 'sun'
		| 'moon'
		| 'wifi'
		| 'wifi-off'
		| 'sync'
		| 'plus'
		| 'close'
		| 'arrow-left'
		| 'arrow-right'
		| 'chevron-left'
		| 'chevron-right'
		| 'clock'
		| 'users'
		| 'search'
		| 'edit'
		| 'trash'
		| 'more'
		| 'delivery'
		| 'wallet'
		| 'kitchen'
		| 'entry'
		| 'exit'
		| 'waste'
		| 'count'
		| 'logout'
		| 'cloud-check'
		| 'cloud-up'
		| 'cloud-alert'
		| 'cloud-off'
		| 'user';

	let {
		name,
		filled = false,
		class: className = 'size-5'
	}: {
		name: IconName;
		filled?: boolean;
		class?: string;
	} = $props();
</script>

<svg
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.85"
	stroke-linecap="round"
	stroke-linejoin="round"
	class={className}
	aria-hidden="true"
>
	{#if name === 'home'}
		{#if filled}
			<path
				d="M4.5 10.75L12 4.5l7.5 6.25V19a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-8.25Z"
				fill="currentColor"
				fill-opacity="0.18"
				stroke="none"
			/>
		{/if}
		<path d="M3.5 10.5L12 3.75l8.5 6.75" />
		<path d="M5.25 9.25V19a1.75 1.75 0 0 0 1.75 1.75h10A1.75 1.75 0 0 0 18.75 19V9.25" />
		<path d="M9.75 20.75v-5.25a2.25 2.25 0 0 1 4.5 0v5.25" />
	{:else if name === 'orders'}
		{#if filled}
			<rect
				x="5.5"
				y="4.5"
				width="13"
				height="16.5"
				rx="2.5"
				fill="currentColor"
				fill-opacity="0.18"
				stroke="none"
			/>
		{/if}
		<rect x="5" y="4.5" width="14" height="16.5" rx="2.5" />
		<path d="M9 4.5V3.75a1.25 1.25 0 0 1 1.25-1.25h3.5A1.25 1.25 0 0 1 15 3.75V4.5" />
		<path d="M8.5 10.5l1.5 1.5 3-3" />
		<path d="M8.5 15.5h7" />
	{:else if name === 'expenses'}
		{#if filled}
			<path
				d="M5.5 4.5h13v15l-2.17-1.5-2.16 1.5-2.17-1.5-2.16 1.5-2.17-1.5-2.17 1.5v-15Z"
				fill="currentColor"
				fill-opacity="0.18"
				stroke="none"
			/>
		{/if}
		<path d="M5.5 4.5h13v15l-2.17-1.5-2.16 1.5-2.17-1.5-2.16 1.5-2.17-1.5-2.17 1.5v-15Z" />
		<path d="M9 9h6" />
		<path d="M9 12.5h6" />
		<path d="M9 16h3.5" />
	{:else if name === 'calendar'}
		{#if filled}
			<rect
				x="3.75"
				y="5"
				width="16.5"
				height="15.5"
				rx="2.75"
				fill="currentColor"
				fill-opacity="0.18"
				stroke="none"
			/>
		{/if}
		<rect x="3.75" y="5" width="16.5" height="15.5" rx="2.75" />
		<path d="M8 3.25v3" />
		<path d="M16 3.25v3" />
		<path d="M3.75 9.75h16.5" />
		<circle cx="8.75" cy="14" r="1" fill="currentColor" stroke="none" />
		<circle cx="12" cy="14" r="1" fill="currentColor" stroke="none" />
		<circle cx="15.25" cy="14" r="1" fill="currentColor" stroke="none" />
		<circle cx="8.75" cy="17.25" r="1" fill="currentColor" stroke="none" />
	{:else if name === 'cupcake'}
		<path
			d="M6.25 13.25h11.5l-1.35 6.35a1.75 1.75 0 0 1-1.71 1.4H9.31a1.75 1.75 0 0 1-1.71-1.4L6.25 13.25Z"
			fill="currentColor"
			fill-opacity="0.14"
		/>
		<path d="M9.5 13.25l.65 7.5" />
		<path d="M14.5 13.25l-.65 7.5" />
		<path
			d="M5.25 13.25a2.25 2.25 0 0 1 .18-4.49A3.5 3.5 0 0 1 12 6.5a3.5 3.5 0 0 1 6.57 2.26 2.25 2.25 0 0 1 .18 4.49H5.25Z"
		/>
		<circle cx="12" cy="4.25" r="1.45" fill="currentColor" fill-opacity="0.25" />
	{:else if name === 'sun'}
		<circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.18" />
		<path d="M12 2.75v2" />
		<path d="M12 19.25v2" />
		<path d="M4.93 4.93l1.42 1.42" />
		<path d="M17.65 17.65l1.42 1.42" />
		<path d="M2.75 12h2" />
		<path d="M19.25 12h2" />
		<path d="M4.93 19.07l1.42-1.42" />
		<path d="M17.65 6.35l1.42-1.42" />
	{:else if name === 'moon'}
		<path
			d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
			fill="currentColor"
			fill-opacity="0.18"
		/>
		<path d="M17.5 5.25v2.5" />
		<path d="M16.25 6.5h2.5" />
	{:else if name === 'wifi'}
		<path d="M4.5 9.5a11.2 11.2 0 0 1 15 0" />
		<path d="M7.75 13a6.5 6.5 0 0 1 8.5 0" />
		<circle cx="12" cy="17.25" r="1.25" fill="currentColor" stroke="none" />
	{:else if name === 'wifi-off'}
		<path d="M4.5 9.5a11.2 11.2 0 0 1 10.6-2.2" />
		<path d="M8.5 12.6a6.5 6.5 0 0 1 7.75.4" />
		<circle cx="12" cy="17.25" r="1.25" fill="currentColor" stroke="none" />
		<path d="M4 4l16 16" />
	{:else if name === 'sync'}
		<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
		<path d="M4 4v4h4" />
		<path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" />
		<path d="M20 20v-4h-4" />
	{:else if name === 'plus'}
		<path d="M12 5.25v13.5" />
		<path d="M5.25 12h13.5" />
	{:else if name === 'close'}
		<path d="M6.5 6.5l11 11" />
		<path d="M17.5 6.5l-11 11" />
	{:else if name === 'arrow-left'}
		<path d="M19 12H5.5" />
		<path d="M11 6.5L5.5 12l5.5 5.5" />
	{:else if name === 'arrow-right'}
		<path d="M5 12h13.5" />
		<path d="M13 6.5L18.5 12 13 17.5" />
	{:else if name === 'chevron-left'}
		<path d="M14.5 6.5L9 12l5.5 5.5" />
	{:else if name === 'chevron-right'}
		<path d="M9.5 6.5L15 12l-5.5 5.5" />
	{:else if name === 'clock'}
		<circle cx="12" cy="12" r="8.25" />
		<path d="M12 7.75V12l3 2" />
	{:else if name === 'users'}
		<circle cx="9.25" cy="8.5" r="3" fill="currentColor" fill-opacity="0.14" />
		<path d="M3.75 19.25a5.5 5.5 0 0 1 11 0" />
		<path d="M16 5.75a2.75 2.75 0 0 1 0 5.5" />
		<path d="M17.25 14.25a4.5 4.5 0 0 1 3 4.25" />
	{:else if name === 'search'}
		<circle cx="11" cy="11" r="6.25" />
		<path d="M15.75 15.75L20 20" />
	{:else if name === 'edit'}
		<path d="M14.5 5.5l4 4" />
		<path
			d="M4.75 15.25L15.5 4.5a2.12 2.12 0 0 1 3 3L7.75 18.25 4 19.5l.75-4.25Z"
			fill="currentColor"
			fill-opacity="0.14"
		/>
	{:else if name === 'trash'}
		<path d="M4.75 7h14.5" />
		<path d="M9.5 4.25h5" />
		<path
			d="M7 7l.85 11.5a1.75 1.75 0 0 0 1.74 1.5h4.82a1.75 1.75 0 0 0 1.74-1.5L17 7"
			fill="currentColor"
			fill-opacity="0.14"
		/>
	{:else if name === 'more'}
		<circle cx="12" cy="5.5" r="1.4" fill="currentColor" stroke="none" />
		<circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
		<circle cx="12" cy="18.5" r="1.4" fill="currentColor" stroke="none" />
	{:else if name === 'delivery'}
		<path
			d="M3.75 7.5a2 2 0 0 1 2-2h8.5a2 2 0 0 1 2 2v8.25H3.75V7.5Z"
			fill="currentColor"
			fill-opacity="0.14"
		/>
		<path d="M16.25 9.5h2.4a1.5 1.5 0 0 1 1.24.66l1.1 1.64c.17.25.26.55.26.85v3.1h-5" />
		<circle cx="7.5" cy="17.25" r="2" />
		<circle cx="17.25" cy="17.25" r="2" />
	{:else if name === 'wallet'}
		<rect
			x="3.75"
			y="6.25"
			width="16.5"
			height="12.5"
			rx="2.5"
			fill="currentColor"
			fill-opacity="0.14"
		/>
		<path d="M15.25 11.25h5v2.5h-5a1.25 1.25 0 0 1 0-2.5Z" />
		<path d="M6.75 6.25l8.5-2.25a1.5 1.5 0 0 1 1.85 1.15l.25 1.1" />
	{:else if name === 'kitchen'}
		<path
			d="M6.25 14.5v4.25a1.5 1.5 0 0 0 1.5 1.5h8.5a1.5 1.5 0 0 0 1.5-1.5V14.5"
			fill="currentColor"
			fill-opacity="0.14"
		/>
		<path
			d="M6.25 14.5a3.25 3.25 0 0 1-.8-6.38A4.25 4.25 0 0 1 12 4.5a4.25 4.25 0 0 1 6.55 3.62 3.25 3.25 0 0 1-.8 6.38H6.25Z"
		/>
		<path d="M9.5 17h5" />
	{:else if name === 'entry'}
		<path d="M12 4.5v10" />
		<path d="M8 10.5l4 4 4-4" />
		<path d="M5 18.5h14" />
	{:else if name === 'exit'}
		<path d="M12 14.5v-10" />
		<path d="M8 8.5l4-4 4 4" />
		<path d="M5 18.5h14" />
	{:else if name === 'waste'}
		<path d="M12 4.25c2.25 2.5 4.75 4.75 4.75 8.25a4.75 4.75 0 1 1-9.5 0c0-2.1.85-3.85 2.15-5.35" />
		<path
			d="M12 17.25a2.25 2.25 0 0 0 2.25-2.25c0-1.45-1.05-2.55-2.25-3.75-1.2 1.2-2.25 2.3-2.25 3.75A2.25 2.25 0 0 0 12 17.25Z"
		/>
	{:else if name === 'count'}
		<rect x="5.5" y="4.5" width="13" height="16" rx="2.25" />
		<path d="M9 10.75l1.75 1.75 4-4" />
		<path d="M9 15.75h6" />
	{:else if name === 'logout'}
		<path
			d="M14.75 7.75V5.5a2 2 0 0 0-2-2h-6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2.25"
		/>
		<path d="M9.5 12H20" />
		<path d="M16.5 8.25 20.25 12 16.5 15.75" />
	{:else if name === 'cloud-check'}
		<path
			d="M7.25 18.75h10a4.25 4.25 0 0 0 .55-8.46 6 6 0 0 0-11.5-1.05 4.75 4.75 0 0 0 .95 9.51Z"
		/>
		<path d="M9.4 13.6l1.85 1.85 3.5-3.55" />
	{:else if name === 'cloud-up'}
		<path
			d="M7.25 18.75h10a4.25 4.25 0 0 0 .55-8.46 6 6 0 0 0-11.5-1.05 4.75 4.75 0 0 0 .95 9.51Z"
		/>
		<path d="M12 16v-4.75" />
		<path d="M9.9 13.1 12 11l2.1 2.1" />
	{:else if name === 'cloud-alert'}
		<path
			d="M7.25 18.75h10a4.25 4.25 0 0 0 .55-8.46 6 6 0 0 0-11.5-1.05 4.75 4.75 0 0 0 .95 9.51Z"
		/>
		<path d="M12 11v2.6" />
		<circle cx="12" cy="16" r="0.95" fill="currentColor" stroke="none" />
	{:else if name === 'cloud-off'}
		<path d="M9.3 7.1a6 6 0 0 1 8.5 3.19 4.25 4.25 0 0 1 2.1 7.4" />
		<path d="M16.1 18.75H7.25a4.75 4.75 0 0 1-.95-9.51" />
		<path d="M4 4l16 16" />
	{:else if name === 'user'}
		<circle cx="12" cy="8.75" r="3.5" />
		<path d="M5.25 19.5a6.75 6.75 0 0 1 13.5 0" />
	{/if}
</svg>
