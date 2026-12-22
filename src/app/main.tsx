import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App.tsx";
import { VoiceSpike } from "./VoiceSpike.tsx";

const root = document.getElementById("root");
if (root) {
	createRoot(root).render(
		<StrictMode>
			<App />
			<VoiceSpike />
		</StrictMode>,
	);
}
