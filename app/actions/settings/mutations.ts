"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
	type ActualPreview,
	applyActualImport,
	previewActualImport as buildPreview,
	loadActualData,
} from "@/lib/actual-import";
import { backupDatabase, backupDirFor } from "@/lib/db/backup";
import { dbPath, sqlite } from "@/lib/db/client";
import { eraseDatabase } from "@/lib/db/erase";
import { restoreDatabase } from "@/lib/db/restore";
import {
	localModelStatus,
	removeLocalModel,
	startLocalModelDownload,
} from "@/lib/local-ai/download";
import { LOCAL_MODEL_IDS } from "@/lib/local-ai/models";
import { serverAction } from "@/lib/server-action";
import { UserError } from "@/lib/user-error";

import { clearApiKey, saveApiKey } from "./key-mutations";
import { clearLocalServer, saveLocalServer } from "./local-server-mutations";
import { listLocalServerModels, testLocalServer } from "./local-server-test";
import { completeOnboarding } from "./onboarding-mutations";
import { saveProfile } from "./profile-mutations";
import { testAiConnection } from "./test-connection";

export {
	clearApiKey,
	clearLocalServer,
	completeOnboarding,
	listLocalServerModels,
	saveApiKey,
	saveLocalServer,
	saveProfile,
	testAiConnection,
	testLocalServer,
};

export type ActualPreviewResult =
	| { success: true; preview: ActualPreview }
	| { success: false; message: string };

const upload = z.instanceof(FormData).transform(async (formData, ctx) => {
	const file = formData.get("file");
	if (!(file instanceof File) || file.size === 0) {
		ctx.addIssue({ code: "custom", message: "Choose a file to import." });
		return z.NEVER;
	}
	return Buffer.from(await file.arrayBuffer());
});

export async function previewActualImport(
	formData: FormData,
): Promise<ActualPreviewResult> {
	const parsed = await upload.safeParseAsync(formData);
	if (!parsed.success) {
		return { success: false, message: parsed.error.issues[0].message };
	}
	try {
		return {
			success: true,
			preview: buildPreview(sqlite, loadActualData(parsed.data)),
		};
	} catch (error) {
		if (error instanceof UserError) {
			return { success: false, message: error.message };
		}
		throw error;
	}
}

export const importActualBudget = serverAction(upload, (bytes) => {
	const data = loadActualData(bytes);
	backupDatabase(sqlite, backupDirFor(dbPath), "actual-import");
	applyActualImport(sqlite, data);
	revalidatePath("/", "layout");
	redirect("/budget");
});

export const importBackup = serverAction(upload, (bytes) => {
	backupDatabase(sqlite, backupDirFor(dbPath), "restore");
	restoreDatabase(sqlite, bytes);
	revalidatePath("/", "layout");
	redirect("/");
});

export const downloadLocalModel = serverAction(
	z.enum(LOCAL_MODEL_IDS, { error: "Unknown model." }),
	(id) => {
		startLocalModelDownload(id);
	},
);

export const deleteLocalModel = serverAction(z.undefined(), () => {
	removeLocalModel();
});

export async function getLocalModelStatus() {
	return localModelStatus();
}

export const eraseAllData = serverAction(
	z
		.string()
		.refine((typed) => typed.trim() === "erase", 'Type "erase" to confirm.'),
	async () => {
		backupDatabase(sqlite, backupDirFor(dbPath), "erase");
		await eraseDatabase();
		revalidatePath("/", "layout");
		redirect("/");
	},
);
