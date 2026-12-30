export const STORE_WHATSAPP = '9647502223313';

// Opens a chat with the store, pre-filled with the product the customer is looking at.
export function productWhatsAppUrl({ id, name, color = '', size = '', english = false }) {
  const link = `https://itsmonarca.com/#product/${id}`;
  const lines = english
    ? [`Hello Monarca, I'd like to ask about:`, name, color && `Colour: ${color}`, size && `Size: ${size}`, link]
    : ['مرحبا Monarca، اريد استفسر عن هالقطعة:', name, color && `اللون: ${color}`, size && `المقاس: ${size}`, link];
  return `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(lines.filter(Boolean).join('\n'))}`;
}
