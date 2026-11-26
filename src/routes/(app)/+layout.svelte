<script lang="ts">
	import BottomNav from '#lib/components/layout/bottom-nav.svelte';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<div class="min-h-dvh pb-24">
	<!-- Hidden, always accessible to assistive tech. -->
	<dl class="sr-only">
		<dt>Sesión</dt>
		<dd>{data.user.fullName}</dd>
	</dl>

	{@render children()}
</div>

<BottomNav />
