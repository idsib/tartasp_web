<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import logo from '#lib/assets/logo.svg';
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import { theme } from '#lib/stores/theme.svelte.js';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	// Prefill the email after a failed attempt so the user only retypes the
	// password. Intentionally non-reactive: it must not overwrite what the user
	// is typing.
	// svelte-ignore state_referenced_locally
	let email = $state(form?.email ?? '');
	let password = $state('');
	let submitting = $state(false);
	let error = $state<string | null>(null);
	let showPassword = $state(false);

	const fieldError = $derived(form?.error ?? error);
	const themeLabel = $derived(
		theme.mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
	);

	async function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		error = null;
		// `use:enhance`-free submission keeps this Phase 0 simple: the form
		// action runs, and on success we navigate. Superforms replaces this in
		// Phase 1 with typed, instant-feedback validation.
		const formData = new FormData(event.currentTarget as HTMLFormElement);
		submitting = true;

		try {
			const response = await fetch('/login?/signin', {
				method: 'POST',
				body: formData,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = await response.json();
			// The action redirects to the dashboard; both result shapes end there.
			if (result?.type === 'redirect' || result?.type === 'success') {
				await goto(resolve('dashboard'), { replace: true });
				return;
			}
			error = result?.data?.error ?? 'No se pudo iniciar sesión';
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
	class="relative flex min-h-dvh flex-col items-center justify-center px-4 py-8"
	style="padding-top: calc(var(--safe-area-top) + 2rem); padding-bottom: calc(var(--safe-area-bottom) + 2rem)"
>
	<div class="absolute top-4 right-4" style="top: max(1rem, var(--safe-area-top))">
		<button
			type="button"
			onclick={() => theme.toggle()}
			aria-label={themeLabel}
			title={themeLabel}
			class="inline-flex size-11 items-center justify-center rounded-full border border-cream-300/80 bg-white/75
			       text-chocolate-700 shadow-xs backdrop-blur-md transition-all hover:border-brand-300 hover:text-brand-600
			       active:scale-95 dark:border-white/10 dark:bg-cream-100/80 dark:hover:border-brand-400/40 dark:hover:text-brand-300"
		>
			<Icon name={theme.mode === 'dark' ? 'sun' : 'moon'} class="size-[18px]" />
		</button>
	</div>

	<div class="w-full max-w-sm">
		<div class="mb-6 text-center">
			<div
				class="surface-card mx-auto flex size-20 items-center justify-center rounded-3xl p-2.5 sm:size-24"
			>
				<img src={logo} alt="Tartas Paola" class="size-full object-contain" />
			</div>
			<h1 class="mt-4 text-xl font-bold tracking-tight text-chocolate-900">Tartas Paola</h1>
			<p class="mt-0.5 text-sm text-chocolate-500">Acceso para el personal autorizado</p>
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
					type={showPassword ? 'text' : 'password'}
					autocomplete="current-password"
					required
					bind:value={password}
					invalid={Boolean(fieldError)}
				/>

				{#if fieldError}
					<p
						class="rounded-lg bg-status-danger/15 px-3 py-2 text-sm text-status-danger"
						role="alert"
					>
						{fieldError}
					</p>
				{/if}

				<label
					class="-mt-1 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-chocolate-700"
				>
					<input
						type="checkbox"
						bind:checked={showPassword}
						class="size-5 rounded border-cream-300 accent-brand-600"
					/>
					Mostrar lo que escribo
				</label>

				<Button type="submit" fullWidth loading={submitting}>Iniciar sesión</Button>
			</form>
		</Card>

		<p class="mt-4 text-center text-xs text-chocolate-400">
			Si no tienes cuenta, pídela a tu administrador.
		</p>
	</div>
</main>
