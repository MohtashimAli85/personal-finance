import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";

export default function PlaceholderPage({ title }: { title: string }) {
	return (
		<PageContainer>
			<PageHeader title={title} />
		</PageContainer>
	);
}
