import type { IntegratedMapStats } from "@/types/maps";
import { fixtureIntegratedMapStats, USE_FIXTURES } from "./fixtures";
import { getIntegratedMapStats } from "./queries/getIntegratedMapStats";

/** Map-level stats for an integrated map's own page (server-only). */
export async function fetchIntegratedMapStats(
	mapId: string,
): Promise<IntegratedMapStats | null> {
	if (USE_FIXTURES) return fixtureIntegratedMapStats(mapId);
	return getIntegratedMapStats(mapId);
}
