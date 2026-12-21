export type OnDeviceSetup = {
	sizeLabel: string;
	sizeBytes: number;
	downloading: boolean;
	downloaded: boolean;
	percent: number;
	error: string | null;
	start: () => void;
};
