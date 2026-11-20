<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import logo from '#lib/assets/logo.svg';
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Prefill the email after a failed attempt so the user only retypes the
	// password. Intentionally non-reactive: it must not overwrite what the user
	// is typing.
	// svelte-ignore state_referenced_locally
	let email = $state(form?.email ?? '');
	let password = $state('');
	let submitting = $state(false);
	let error = $state<string | null>(null);

	// Session already exists -> straight to the app.
	$effect(() => {
		if (data.alreadySignedIn) void goto(resolve('dashboard'), { replace: true });
	});

	const fieldError = $derived(form?.error ?? error);

	async function onSubmit(event: SubmitEvent) {
		error = null;
		// `use:enhance`-free submission keeps this Phase 0 simple: the form
		// action runs, and on success we navigate. Superforms replaces this in
		// Phase 1 with typed, instant-feedback validation.
		const formData = new FormData(event.currentTarget as HTMLFormElement);
		submitting = true;

		try {
			const response = await fetch('/login', {
				method: 'POST',
				body: formData,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = await response.json();
			if (result?.type === 'success') {
				await goto(resolve('dashboard'), { replace: true });
			} else {
				error = result?.data?.error ?? 'No se pudo iniciar sesión';
			}
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Error de red';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Iniciar sesión · Tartas Paola</title>
</svelte:head>

<main
	class="flex min-h-dvh flex-col items-center justify-center px-4 py-8"
	style="padding-top: calc(var(--safe-area-top) + 2rem); padding-bottom: calc(var(--safe-area-bottom) + 2rem)"
>
	<div class="w-full max-w-sm">
		<div class="mb-6 text-center">
			<img src={logo} alt="Tartas Paola" class="mx-auto h-20 w-20 sm:h-28 sm:w-28" />
			<h1 class="mt-3 text-xl font-semibold text-chocolate-900">Tartas Paola</h1>
			<p class="text-sm text-chocolate-500">Acceso para el personal autorizado</p>
		</div>

		<Card class="p-4 sm:p-5">
			<form method="POST" action="?/signin" onsubmit={onSubmit} class="flex flex-col gap-4">
				<Input
					label="Email"
					name="email"
					type="email"
					autocomplete="email"
					required
					bind:value={email}
					placeholder="nombre@tartaspaola.com"
				/>

				<Input
					label="Contraseña"
					name="password"
					type="password"
					autocomplete="current-password"
					required
					bind:value={password}
					invalid={Boolean(fieldError)}
					hint={fieldError ?? undefined}
				/>

				<Button type="submit" fullWidth loading={submitting}>Iniciar sesión</Button>
			</form>
		</Card>

		<p class="mt-4 text-center text-xs text-chocolate-400">
			Si no tienes cuenta, pídela a tu administrador.
		</p>
	</div>
</main>
