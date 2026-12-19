const q = (params) => `/grocery/products?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`

/** Page for a category of any level, a shop, a campaign or a brand. */
export const listLink = q
export const categoryLink = (category) => q({ [`${category.type}Id`]: category._id })
export const shopLink = (shop) => q({ sellerId: shop._id, title: shop.shopName })

/** Where a banner set up in the admin panel leads. */
export function bannerLink({ linkType, linkValue, title }) {
  if (!linkValue || linkType === "none") return ""
  if (linkType === "url") return linkValue
  if (linkType === "product") return `/grocery/product/${linkValue}`
  if (linkType === "seller") return q({ sellerId: linkValue, title })
  if (linkType === "campaign") return q({ campaignId: linkValue, title: title || "Offers" })
  return q({ [`${linkType}Id`]: linkValue })
}
