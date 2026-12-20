import type {
  AdminTabId,
  AdminListResponse,
  AdminSortBy,
  AdminUserSummary,
  AdminWalletSummary,
  AdminCreditLogItem,
  AdminTokenRecordItem,
  CmsFetcher,
  SortOrder,
} from "@/interfaces/cms";
import {
  DEFAULT_CMS_SORTS,
  DEFAULT_USER_FILTERS,
  DEFAULT_WALLET_FILTERS,
  DEFAULT_CREDIT_LOG_FILTERS,
  DEFAULT_TOKEN_RECORD_FILTERS,
} from "./config";
import {
  listAdminUsers,
  listAdminWallets,
  listAdminCreditLogs,
  listAdminTokenRecords,
} from "./api";
import type { CmsStore } from "./data-store";

export const DEFAULT_CMS_FILTERS = {
  ...DEFAULT_USER_FILTERS,
  ...DEFAULT_WALLET_FILTERS,
  ...DEFAULT_CREDIT_LOG_FILTERS,
  ...DEFAULT_TOKEN_RECORD_FILTERS,
};

export interface CmsListView {
  filters: typeof DEFAULT_CMS_FILTERS;
  page: number;
  pageSize: number;
  sortBy: AdminSortBy;
  sortOrder: SortOrder;
}

export function getDefaultCmsView(tab: AdminTabId): CmsListView {
  return {
    filters: DEFAULT_CMS_FILTERS,
    page: 1,
    pageSize: 20,
    sortBy: DEFAULT_CMS_SORTS[tab].sortBy,
    sortOrder: DEFAULT_CMS_SORTS[tab].sortOrder,
  };
}

export const DEFAULT_CMS_VIEW: CmsListView = getDefaultCmsView("users");

export type CmsListItem =
  | AdminUserSummary
  | AdminWalletSummary
  | AdminCreditLogItem
  | AdminTokenRecordItem;

export const CMS_LIST_ROUTES: Record<string, AdminTabId | undefined> = {
  "/cms/users": "users",
  "/cms/wallets": "wallets",
  "/cms/credit-logs": "creditLogs",
  "/cms/token-records": "tokenRecords",
};
const loaders = {
  users: listAdminUsers,
  wallets: listAdminWallets,
  creditLogs: listAdminCreditLogs,
  tokenRecords: listAdminTokenRecords,
};

export function loadCmsList(
  store: CmsStore,
  fetcher: CmsFetcher,
  tab: AdminTabId,
  view: CmsListView,
  force = false,
) {
  return store.load<AdminListResponse<CmsListItem>>(
    tab,
    JSON.stringify(view),
    () =>
      loaders[tab](fetcher, view.page, view.pageSize, view.filters, {
        sortBy: view.sortBy,
        sortOrder: view.sortOrder,
      }),
    force,
  );
}
