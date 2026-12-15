import { bankTransactionsTour } from "./bank-transactions";
import { budgetTour } from "./budget";
import { chatTour } from "./chat";
import { dashboardTour } from "./dashboard";
import { goalsTour } from "./goals";
import { moreTour } from "./more";
import { transactionsTour } from "./transactions";
import type { TourDefinition } from "./types";

export const TOURS: TourDefinition[] = [
	dashboardTour,
	budgetTour,
	transactionsTour,
	bankTransactionsTour,
	goalsTour,
	chatTour,
	moreTour,
];

export function findTour(pathname: string) {
	return TOURS.find((tour) => tour.matches(pathname));
}
