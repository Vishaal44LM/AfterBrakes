import { lazy } from 'react';

type CustomerViewModule = typeof import('./DealerCustomerView');

let loadedView: CustomerViewModule['default'] | undefined;
let pendingView: Promise<CustomerViewModule> | undefined;

export function preloadDealerCustomerView() {
  pendingView ??= import('./DealerCustomerView').then(module => {
    loadedView = module.default;
    return module;
  }).catch(error => {
    pendingView = undefined;
    throw error;
  });
  return pendingView;
}

const LazyCustomerView = lazy(preloadDealerCustomerView);

export default function DealerCustomerViewRoute() {
  const CustomerView = loadedView ?? LazyCustomerView;
  return <CustomerView />;
}
