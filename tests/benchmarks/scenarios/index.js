import { backgroundChurnScenario } from './background-churn.js';
import { memoryRetentionScenario } from './memory-retention.js';
import { mountBurstScenario } from './mount-burst.js';
import { nodeReuseScenario } from './node-reuse.js';
import { styleAttrChurnScenario } from './style-attr-churn.js';
import { styleRulesScenario } from './style-rules.js';

export const ALL_SCENARIOS = [
	mountBurstScenario,
	backgroundChurnScenario,
	nodeReuseScenario,
	styleAttrChurnScenario,
	styleRulesScenario,
	memoryRetentionScenario,
];

/**
 * Filter benchmark scenarios by exact id list. Returns all scenarios when `ids` is empty/null.
 *
 * @param {string[] | null} [ids]
 */
export function selectScenarios(ids = null) {
	if (!ids || ids.length === 0) return [...ALL_SCENARIOS];
	const known = new Map(ALL_SCENARIOS.map(s => [s.id, s]));
	const selected = [];
	for (const id of ids) {
		const match = known.get(id);
		if (!match) {
			const available = ALL_SCENARIOS.map(s => s.id).join(', ');
			throw new Error(`Unknown benchmark scenario "${id}". Available: ${available}`);
		}
		selected.push(match);
	}
	return selected;
}
