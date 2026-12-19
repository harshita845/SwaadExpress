// Where grocery taps lead (web: Grocery/user/links.js). Lists of any kind open /grocery/products
// with the filter in the route params.
import { router } from "expo-router";
import { Linking } from "react-native";
import { openLink } from "../../navigation/links";

const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v));

export const openList = (params) => router.push({ pathname: "/grocery/products", params: clean(params) });
export const openCategory = (category) => openList({ [`${category.type}Id`]: category._id });
export const openShop = (shop) => openList({ sellerId: shop._id, title: shop.shopName });
export const openProduct = (id) => router.push(`/grocery/product/${id}`);
export const openOrder = (id) => router.push(`/grocery/orders/${id}`);

/** Opens what a banner set up in the admin panel points at; false when it points nowhere. */
export function bannerAction({ linkType, linkValue, title }) {
  if (!linkValue || linkType === "none") return null;
  if (linkType === "url") {
    return () => (/^https?:/i.test(linkValue) ? Linking.openURL(linkValue).catch(() => {}) : openLink(linkValue));
  }
  if (linkType === "product") return () => openProduct(linkValue);
  if (linkType === "seller") return () => openList({ sellerId: linkValue, title });
  if (linkType === "campaign") return () => openList({ campaignId: linkValue, title: title || "Offers" });
  return () => openList({ [`${linkType}Id`]: linkValue });
}
