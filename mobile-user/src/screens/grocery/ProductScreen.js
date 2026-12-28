// One product (web: Grocery/user/pages/Product.jsx).
import { useLocalSearchParams } from "expo-router";
import { Heart, RotateCcw, Share2, Store } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import Text from "../../components/ui/Text";
import { groceryPublic } from "../../api/grocery";
import { FloatingCartBar, GroceryOff, GroceryScreen, RoundButton, useGroceryOff } from "../../components/grocery/frame";
import { formatDate } from "../../components/grocery/format";
import { useQuery } from "../../components/grocery/hooks";
import { openShop } from "../../components/grocery/links";
import { useStore } from "../../components/grocery/store";
import { Card, GButton, Loaded, Picture, Price, ProductRow, Rating, SectionTitle, Skeleton, Stepper, usePalette } from "../../components/grocery/ui";
import { toast } from "../../components/ui/Toast";

function Gallery({ product }) {
  const p = usePalette();
  const [index, setIndex] = useState(0);
  const images = product.images.length ? product.images : [""];
  return (
    <View>
      <Picture src={images[index]} label={product.name} width={380} style={[styles.main, { borderColor: p.border }]} />
      {images.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 12 }}>
          {images.map((src, i) => (
            <Pressable
              key={src}
              onPress={() => setIndex(i)}
              accessibilityRole="button"
              accessibilityLabel={`Picture ${i + 1}`}
              accessibilityState={{ selected: i === index }}
              style={[styles.thumb, { borderColor: i === index ? "#D4AF37" : "transparent" }]}
            >
              <Picture src={src} style={{ width: 64, height: 64, backgroundColor: "#ffffff" }} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

export function ReviewList({ reviews }) {
  const p = usePalette();
  return (
    <View style={{ gap: 12 }}>
      {reviews.map((r) => (
        <Card key={r._id} style={{ padding: 16 }}>
          <View style={styles.reviewHead}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>{r.userName}</Text>
            <Rating value={r.rating} />
            <Text style={{ marginLeft: "auto", fontSize: 12, color: p.soft }}>{formatDate(r.createdAt)}</Text>
          </View>
          {r.comment ? <Text style={{ marginTop: 6, fontSize: 14, color: p.isDark ? "#d1d5dc" : "#364153" }}>{r.comment}</Text> : null}
          {r.images?.length > 0 ? (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              {r.images.map((src) => (
                <Picture key={src} src={src} fit="cover" style={{ width: 64, height: 64, borderRadius: 8 }} />
              ))}
            </View>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

function Reviews({ productId, first }) {
  const [pages, setPages] = useState([first]);
  const [busy, setBusy] = useState(false);
  const last = pages[pages.length - 1];
  const reviews = pages.flatMap((page) => page.items);
  if (!reviews.length) return null;
  const more = async () => {
    setBusy(true);
    try {
      const next = await groceryPublic.get(`/products/${productId}/reviews`, { page: last.page + 1, limit: last.limit });
      setPages((now) => [...now, next]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <SectionTitle title="Reviews" subtitle={`${last.total} from customers`} />
      <ReviewList reviews={reviews} />
      {last.page < last.totalPages ? <GButton tone="line" title="More reviews" busy={busy} onPress={more} style={{ marginTop: 12, alignSelf: "flex-start" }} /> : null}
    </View>
  );
}

function Details({ data: { product, seller, similar, reviews } }) {
  const p = usePalette();
  const { quantities, setQuantity } = useStore();
  const [variantId, setVariantId] = useState(() => (product.variants.find((v) => v.inStock) || product.variants[0])._id);
  const variant = product.variants.find((v) => v._id === variantId);
  const quantity = quantities[variantId];
  const problem = !product.deliverable ? `${seller.shopName} does not deliver to your place right now` : !variant.inStock && !quantity ? "Out of stock" : "";

  return (
    <View style={{ gap: 32 }}>
      <View>
        <Gallery product={product} />
        <View style={{ marginTop: 24 }}>
          {product.brand ? <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.3, color: p.gold }}>{product.brand.toUpperCase()}</Text> : null}
          <Text style={{ marginTop: 4, fontSize: 20, fontWeight: "800", lineHeight: 27, color: p.text }}>{product.name}</Text>
          {product.ratingAverage > 0 ? (
            <View style={{ marginTop: 8 }}>
              <Rating value={product.ratingAverage} count={product.ratingCount} />
            </View>
          ) : null}
          {product.variants.length > 1 ? (
            <View style={styles.sizes} accessibilityRole="radiogroup" accessibilityLabel="Size">
              {product.variants.map((v) => (
                <Pressable
                  key={v._id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: v._id === variantId }}
                  onPress={() => setVariantId(v._id)}
                  style={[
                    styles.size,
                    { borderColor: v._id === variantId ? "#B8902A" : p.border, backgroundColor: v._id === variantId ? p.tint : "transparent", opacity: v.inStock ? 1 : 0.5 },
                  ]}
                >
                  <Text style={{ fontSize: 14, fontWeight: "600", color: p.text }}>{v.name}</Text>
                  <Price price={v.price} mrp={v.mrp} />
                </Pressable>
              ))}
            </View>
          ) : null}
          <Card style={styles.buyBox}>
            <View style={{ flex: 1 }}>
              <Price big price={variant.price} mrp={variant.mrp} />
              <Text style={{ fontSize: 12, color: p.soft }}>
                {[variant.name, "Inclusive of taxes"].filter(Boolean).join(" · ")}
                {variant.discountPercent > 0 ? <Text style={{ fontSize: 12, fontWeight: "700", color: p.green }}>{`  ${variant.discountPercent}% off`}</Text> : null}
              </Text>
            </View>
            {problem ? (
              <Text style={{ flexShrink: 1, maxWidth: "50%", fontSize: 14, fontWeight: "600", color: p.red }}>{problem}</Text>
            ) : (
              <Stepper big label={product.name} quantity={quantity} max={variant.maxQuantity} onChange={(n) => setQuantity(product._id, variantId, n, seller)} />
            )}
          </Card>
          <Pressable onPress={() => openShop(seller)} accessibilityRole="button" accessibilityLabel={`More from ${seller.shopName}`}>
            <Card style={styles.shop}>
              <Store size={20} color={p.gold} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: p.text }}>
                  {seller.shopName}
                </Text>
                <Text style={{ fontSize: 12, lineHeight: 24, color: p.soft }}>
                  {[seller.locality || seller.city, seller.distanceKm !== null && seller.distanceKm !== undefined && `${seller.distanceKm} km away`].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <Rating value={seller.ratingAverage} />
            </Card>
          </Pressable>
          <View style={styles.returnNote}>
            <RotateCcw size={16} color={p.soft} />
            <Text style={{ fontSize: 12, color: p.soft }}>{product.isReturnable ? "This item can be returned after delivery" : "This item cannot be returned"}</Text>
          </View>
          {product.description ? (
            <View style={{ marginTop: 20 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>About this product</Text>
              <Text style={{ marginTop: 6, fontSize: 14, lineHeight: 23, color: p.isDark ? "#d1d5dc" : "#4a5565" }}>{product.description}</Text>
            </View>
          ) : null}
          {product.manufacturedAt || product.expiresAt ? (
            <View style={styles.dates}>
              {[
                ["Packed on", product.manufacturedAt],
                ["Best before", product.expiresAt],
              ]
                .filter(([, date]) => date)
                .map(([label, date]) => (
                  <View key={label} style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, color: p.soft }}>{label}</Text>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: p.text }}>{formatDate(date)}</Text>
                  </View>
                ))}
            </View>
          ) : null}
        </View>
      </View>
      {similar.length > 0 ? (
        <View>
          <SectionTitle title="You may also like" />
          <ProductRow products={similar} />
        </View>
      ) : null}
      <Reviews productId={product._id} first={reviews} />
    </View>
  );
}

export default function GroceryProductScreen() {
  const { id } = useLocalSearchParams();
  const off = useGroceryOff();
  const { place, wishlist, toggleWish } = useStore();
  const query = useQuery(() => groceryPublic.get(`/products/${id}`, place), [id, place]);
  const product = query.data?.product;
  const current = product && (product._id === id || product.slug === id);
  const wished = current && wishlist.has(product._id);

  const share = () => {
    Share.share({ message: `${product.name} on SwaadExpress` }).catch(() => {});
  };

  return (
    <GroceryScreen
      title={current ? product.name : "Product"}
      bottom={112}
      overlay={off ? null : <FloatingCartBar />}
      action={
        current ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <RoundButton icon={Share2} size={16} label="Share" onPress={share} />
            <RoundButton icon={Heart} size={16} label={wished ? "Remove from wishlist" : "Save to wishlist"} filled={wished ? "#ef4444" : undefined} onPress={() => toggleWish(product._id)} />
          </View>
        ) : null
      }
    >
      {off ? (
        <GroceryOff />
      ) : (
        <Loaded
          query={current || query.error ? query : { ...query, data: null, loading: true }}
          skeleton={
            <View style={{ gap: 24 }}>
              <Skeleton style={{ width: "100%", aspectRatio: 1 }} />
              <Skeleton style={{ height: 320 }} />
            </View>
          }
        >
          {(data) => <Details key={data.product._id} data={data} />}
        </Loaded>
      )}
    </GroceryScreen>
  );
}

const styles = StyleSheet.create({
  main: { width: "100%", aspectRatio: 1, borderRadius: 16, borderWidth: 1, backgroundColor: "#ffffff", padding: 16 },
  thumb: { borderRadius: 12, borderWidth: 2, overflow: "hidden" },
  reviewHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  sizes: { marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  size: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 8 },
  buyBox: { marginTop: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, padding: 16 },
  shop: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  returnNote: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 },
  dates: { marginTop: 16, flexDirection: "row", gap: 12 },
});
