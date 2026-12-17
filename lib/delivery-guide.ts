import { DELIVERY_GUIDE_URL, STORE } from "./config";
import { formatPrice } from "./format";

/** Customer-facing number for delivery problems, e.g. "0305 4471454". */
export const helpline = () => STORE.phone.replace(/^\+92\s?/, "0");

/**
 * WhatsApp message sent to every customer after ordering: delivery is free, pay only the COD amount,
 * open the parcel, and call us instead of refusing if the rider asks for extra money / advance.
 */
export function deliveryGuideMessage(o: { customer_name: string; order_number: string; total: number; items?: string; phone?: string }) {
  const first = o.customer_name.trim().split(/\s+/)[0] || "";
  const amount = formatPrice(Number(o.total));
  const site = STORE.siteUrl.replace(/\/$/, "");
  const link = o.phone ? `${site}/order/${o.order_number}?phone=${encodeURIComponent(o.phone)}` : site;
  return [
    `Assalam o Alaikum ${first}! Homiqo order *${o.order_number}* confirm ✅`,
    o.items ? `📦 ${o.items}` : null,
    `💵 Sirf *${amount}* dein — delivery FREE, extra/advance *nahi*`,
    `🔍 Parcel khol kar check karein, phir payment`,
    `🛵 Rider extra paise maange ya bura behave kare to parcel wapas *na* karein — foran call karein: *${helpline()}*`,
    DELIVERY_GUIDE_URL ? `🎥 ${DELIVERY_GUIDE_URL}` : null,
    `🔗 Order dekhein: ${link}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

export const waTo = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.startsWith("92") ? d : d.startsWith("0") ? "92" + d.slice(1) : d.length === 10 ? "92" + d : d;
};

/**
 * WhatsApp message asking the customer to share their location: the link opens their order page, where one tap
 * ("📍 Location bhejein") saves it on the order (rpc customer_share_location). For orders with no location.
 */
export function locationRequestMessage(o: { customer_name: string; order_number: string; phone: string }) {
  const first = o.customer_name.trim().split(/\s+/)[0] || "";
  const link = `${STORE.siteUrl.replace(/\/$/, "")}/order/${o.order_number}?phone=${encodeURIComponent(o.phone)}&loc=1`;
  return [
    `Assalam o Alaikum ${first}! Homiqo se aap ka order *${o.order_number}* ready ho raha hai 📦`,
    `Rider aap ke ghar tak asaani se pohanch sake, is liye neeche link khol kar *📍 Location bhejein* dabayein (sirf 1 tap):`,
    link,
    `Ya isi chat mein apni *location pin* bhej dein (📎 → Location). Shukriya!`,
  ].join("\n");
}
