import type { Document } from "mongodb";
import { MongoClient } from "mongodb";

declare global {
	// eslint-disable-next-line no-var
	var __mongoClient: MongoClient | undefined;
	// eslint-disable-next-line no-var
	var __mcpMongoClient: Promise<MongoClient> | undefined;
}

// Public MCP queries get their own small pool, so a burst of slow calls can't take the
// connections portal pages need. Past the pool, a call waits at most 2 s, then fails
// with MongoWaitQueueTimeoutError.
const MCP_MAX_POOL_SIZE = 10;
const MCP_WAIT_QUEUE_TIMEOUT_MS = 2_000;

function readonlyUri(): string {
	const uri = process.env.MONGODB_URI_READONLY;
	if (!uri) {
		throw new Error("MONGODB_URI_READONLY environment variable is not set");
	}
	return uri;
}

export async function getMongoClient(): Promise<MongoClient> {
	if (globalThis.__mongoClient) {
		return globalThis.__mongoClient;
	}

	const client = new MongoClient(readonlyUri());
	await client.connect();

	globalThis.__mongoClient = client;
	return client;
}

export async function getMongoCollection<T extends Document = Document>(
	collectionName: string = "datasets",
) {
	const client = await getMongoClient();
	const db = client.db("proteinxlocation");
	return db.collection<T>(collectionName);
}

// Caches the connect promise, not the client: concurrent first calls would otherwise each
// open their own pool and defeat the cap.
function getMcpMongoClient(): Promise<MongoClient> {
	if (!globalThis.__mcpMongoClient) {
		const client = new MongoClient(readonlyUri(), {
			maxPoolSize: MCP_MAX_POOL_SIZE,
			waitQueueTimeoutMS: MCP_WAIT_QUEUE_TIMEOUT_MS,
		});
		globalThis.__mcpMongoClient = client.connect().catch((error) => {
			globalThis.__mcpMongoClient = undefined;
			throw error;
		});
	}
	return globalThis.__mcpMongoClient;
}

export async function getMcpMongoCollection<T extends Document = Document>(
	collectionName: string,
) {
	const client = await getMcpMongoClient();
	return client.db("proteinxlocation").collection<T>(collectionName);
}
