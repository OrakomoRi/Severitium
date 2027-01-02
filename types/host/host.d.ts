export {};

declare global {
	interface GMXhrResponse {
		status: number;
		responseText: string;
		response: unknown;
	}

	interface GMXhrDetails {
		method: 'GET' | 'POST' | 'HEAD';
		url: string;
		nocache?: boolean;
		timeout?: number;
		responseType?: 'text' | 'json' | 'blob' | 'arraybuffer';
		onload?(response: GMXhrResponse): void;
		onerror?(error: unknown): void;
		ontimeout?(): void;
		onabort?(): void;
	}

	function GM_xmlhttpRequest(details: GMXhrDetails): { abort(): void };
	function GM_getValue<T>(key: string, defaultValue?: T): T;
	function GM_setValue(key: string, value: unknown): void;
	function GM_openInTab(url: string, options?: { active?: boolean }): void;
	function GM_registerMenuCommand(caption: string, fn: () => void): unknown;
	const GM_info: { script?: { version?: string } } | undefined;
	const unsafeWindow: Window;

	const modAPI: {
		fetch(url: string): Promise<Response>;
		getValue<T>(key: string, defaultValue?: T): Promise<T>;
		setValue(key: string, value: unknown): Promise<void>;
		openExternal(url: string): void;
		updateSelf(url: string): Promise<unknown>;
		restart(): void;
	};
}
