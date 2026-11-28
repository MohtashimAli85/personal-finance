import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import ImportFromDesktopApp from "../components/data-transfer/import-from-desktop-app";

export default function ImportDataPage() {
	return (
		<PageContainer>
			<PageHeader
				title="Import existing database"
				description="Copy a plaintext Electron db.sqlite into the encrypted database."
			/>
			<ImportFromDesktopApp />
		</PageContainer>
	);
}
