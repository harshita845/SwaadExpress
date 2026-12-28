import { useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import DeliveryV2Router from './DeliveryV2Router';
import { DeliveryNotificationProvider } from '@food/context/DeliveryNotificationContext';
import { FoodOfferBanner } from '@/modules/Grocery/delivery/GroceryJobs';
import DeliveryErrorBoundary from './components/DeliveryErrorBoundary';
import { isRinging, subscribeRing } from './utils/ring';
import './deliveryTheme.css';

// The rider's fonts: added here, so that the page does not wait for them.
const fonts = document.createElement('link');
fonts.rel = 'stylesheet';
fonts.href = 'https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@500;600;700;800&family=Sora:wght@600;700&display=swap';
document.head.append(fonts);

const HOME_TABS = /^\/food\/delivery(\/(feed|pocket|orders|history|profile))?\/?$/;

/** A new order rings on every page, but only the home page and its tabs show it: elsewhere this bar leads there. */
function OfferBar() {
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const ringing = useSyncExternalStore(subscribeRing, () => isRinging('food:'));
	if (!ringing || HOME_TABS.test(pathname)) return null;
	return (
		<div className="fixed inset-x-0 bottom-[100px] z-[300] px-6">
			<FoodOfferBanner onClick={() => navigate('/food/delivery/feed')} className="shadow-xl" />
		</div>
	);
}

function DeliveryV2Module() {
	return (
		<DeliveryErrorBoundary>
			<DeliveryNotificationProvider>
				<div className="delivery-v2-theme">
					<DeliveryV2Router />
					<OfferBar />
				</div>
			</DeliveryNotificationProvider>
		</DeliveryErrorBoundary>
	);
}

export default DeliveryV2Module;
