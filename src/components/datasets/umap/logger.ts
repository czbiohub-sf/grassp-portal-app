type LogLevel = "debug" | "info" | "warn" | "error";
const Levels: Record<LogLevel, number> = {
	debug: 10,
	info: 20,
	warn: 30,
	error: 40,
};
const Colors: Record<LogLevel, string> = {
	debug: "\x1b[90m",
	info: "\x1b[36m",
	warn: "\x1b[33m",
	error: "\x1b[31m",
};
type Module =
	| "ThreeDimScatterPlot"
	| "Layer"
	| "LayerManager"
	| "ScatterPlotContext";
function getMode(): "production" | "development" {
	const nodeEnv =
		typeof process !== "undefined" ? process.env?.NODE_ENV : undefined;
	if (nodeEnv === "production") return "production";
	if (
		typeof window !== "undefined" &&
		(
			window as unknown as {
				NODE_ENV?: string;
			}
		).NODE_ENV === "production"
	) {
		return "production";
	}
	return "development";
}
export class Logger {
	private static logLevel_: LogLevel =
		getMode() === "production" ? "warn" : "debug";
	public static setLogLevel(level: LogLevel) {
		Logger.logLevel_ = level;
	}
	public static getLogLevel(): LogLevel {
		return Logger.logLevel_;
	}
	public static debug(module: Module, message: string, ...params: unknown[]) {
		Logger.log("debug", module, message, ...params);
	}
	public static info(module: Module, message: string, ...params: unknown[]) {
		Logger.log("info", module, message, ...params);
	}
	public static warn(module: Module, message: string, ...params: unknown[]) {
		Logger.log("warn", module, message, ...params);
	}
	public static error(module: Module, message: string, ...params: unknown[]) {
		Logger.log("error", module, message, ...params);
	}
	private static log(
		level: LogLevel,
		module: Module,
		message: string,
		...args: unknown[]
	) {
		if (Levels[level] < Levels[Logger.logLevel_]) return;
		const timestamp = new Date().toISOString();
		const color = Colors[level];
		const tag = `${color}[${timestamp}][${level.toUpperCase()}][${module}]`;
		const output = [tag, message, ...args];
		switch (level) {
			case "debug":
				console.debug(...output);
				break;
			case "info":
				console.info(...output);
				break;
			case "warn":
				console.warn(...output);
				break;
			case "error":
				console.error(...output);
				break;
		}
	}
}
export type { LogLevel, Module };
