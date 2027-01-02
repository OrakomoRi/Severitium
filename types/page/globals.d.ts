export {};

declare global {
	interface SeveritiumRuleSink {
		active(): boolean;
		inserted(rule: CSSStyleRule): void;
		deleted(rule: CSSStyleRule): void;
	}

	interface SeveritiumDevScope {
		readonly signal: AbortSignal;
		readonly carried: Map<string, unknown>;
		readonly globals: Record<string, unknown>;
		started: boolean;
		completed: boolean;
		error: unknown;
		onDispose(fn: () => void): void;
		setRuleSink(sink: SeveritiumRuleSink): void;
		dispose(): unknown[];
	}

	const __svScope: SeveritiumDevScope | undefined;
	const __SEVERITIUM_DEV_HMR__: boolean;

	interface SeveritiumHostInfo {
		readonly version: string | null;
		readonly bridgeAck?: true;
		readonly source?: string;
		readonly hotReload?: boolean;
	}

	interface SeveritiumPublicApi {
		hotReload: unknown;
		reloadResources(): Promise<void>;
	}

	interface Window {
		readonly __SEVERITIUM__?: SeveritiumHostInfo;
		Severitium?: SeveritiumPublicApi;
		Nuntaria?: unknown;
		Coloris?: unknown;
		BreeziumSelect?: unknown;
	}

	interface DocumentEventMap {
		'severitium:log': Event;
		'severitium:ready': Event;
	}

	interface WindowEventMap {
		'severitium:fetch': CustomEvent<{ id: string; url: string; format: string }>;
		'severitium:fetch:response': CustomEvent<{ id: string; data?: unknown; error?: string }>;
		'severitium:store:get': CustomEvent<{ id: string; key: string; default: unknown }>;
		'severitium:store:set': CustomEvent<{ id?: string; key: string; value: unknown }>;
		'severitium:store:response': CustomEvent<{ id: string; value?: unknown; error?: string }>;
		'severitium:store:set:response': CustomEvent<{ id: string; error?: string }>;
		'severitium:open-tab': CustomEvent<{ url: string }>;
		'severitium:update': CustomEvent<{ hash: string }>;
		'severitium:nickname': CustomEvent<{ nick: string }>;
		'severitium:telemetry-change': CustomEvent<{ enabled: boolean }>;
		'theme:savethemes': Event;
	}
}
