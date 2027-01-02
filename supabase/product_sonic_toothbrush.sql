-- 29 Dec 2026: new product "Sonic Electric Toothbrush X-3" (owner: "add this product for 1700"). Images in public/media/img/sonic-electric-toothbrush-x3*.webp
insert into products (name, slug, category, short_description, description, features, price, compare_at_price, stock, images, videos, is_active, is_featured, sort_order, faqs, bundle_save)
values (
  'Sonic Electric Toothbrush X-3',
  'sonic-electric-toothbrush-x3',
  'Health & Care',
  'Rechargeable sonic toothbrush with 6 cleaning modes, 2-minute smart timer and IPX7 waterproof body.',
  $d$A powerful sonic toothbrush that cleans better than brushing by hand. The bristles vibrate 32,000–42,000 times a minute to lift plaque and stains from every tooth, with 6 modes for sensitive teeth, whitening and gum care.

## Why you'll love it
- 6 cleaning modes: sensitive, gentle, clean, massage, gum protection and whitening
- 32,000–42,000 vibrations per minute
- 2-minute smart timer with a 30-second reminder to move to the next area
- Remembers your last mode for the next use
- USB rechargeable, with a red/green charging light
- IPX7 waterproof body, safe to rinse under the tap

## How to use it
Put toothpaste on the brush head and wet it. Place the brush against your teeth, then press the button to start. Move it slowly over all teeth; it stops by itself after 2 minutes. Rinse the brush head and body with water.

## Care
Replace the brush head about once a month, or when the bristles bend outward. Charge with any USB adapter, power bank or laptop.

## Delivery in Pakistan
Cash on delivery across Pakistan, usually delivered in 2–5 working days. Open the parcel and check it before paying.$d$,
  array['6 cleaning modes incl. whitening & gum care','32,000–42,000 sonic vibrations per minute','2-minute smart timer with 30-second reminder','USB rechargeable','IPX7 waterproof'],
  1700, 2299, 20,
  array['/media/img/sonic-electric-toothbrush-x3.webp','/media/img/sonic-electric-toothbrush-x3-heads.webp'],
  '{}', true, true, 12,
  $j$[{"q":"How is it charged?","a":"With a USB cable, so a phone charger, power bank or laptop works. The light turns green when it is full."},
      {"q":"Is it waterproof?","a":"Yes, the body is IPX7 waterproof, so you can rinse it under the tap. Don't charge it in a wet or hot place."},
      {"q":"How often should I change the brush head?","a":"About once a month, or when the bristles start bending outward."},
      {"q":"My gums bled a little at first, is that normal?","a":"Slight bleeding in the first few days is common when starting an electric toothbrush. Use the gentle or sensitive mode, and see a dentist if it continues."},
      {"q":"Can children use it?","a":"It is not meant for children under 6. Older children should use it with an adult's help."}]$j$::jsonb,
  300
)
on conflict do nothing
returning id, slug, price;

-- 29 Dec: better media. main = X-3 stock box photo (Daraz listing, 3 colours), features card (made by us from the manual's specs),
-- owner's 2 photos; video = 12 s slideshow of those 4 (public/media/video/sonic-electric-toothbrush-x3.mp4).
update products set images = array['/media/img/sonic-electric-toothbrush-x3-main.webp','/media/img/sonic-electric-toothbrush-x3-features.webp',
  '/media/img/sonic-electric-toothbrush-x3.webp','/media/img/sonic-electric-toothbrush-x3-heads.webp'],
  videos = array['/media/video/sonic-electric-toothbrush-x3.mp4'] where slug = 'sonic-electric-toothbrush-x3';

-- 29 Dec (owner): removed his 2 phone photos from the gallery and the video. Images = main + features card; video = those 2 slides.
update products set images = array['/media/img/sonic-electric-toothbrush-x3-main.webp','/media/img/sonic-electric-toothbrush-x3-features.webp']
  where slug = 'sonic-electric-toothbrush-x3';

-- 29 Dec (owner sent 2 pictures): black lifestyle shot + 3-colour shot go first; video rebuilt from all 4 (12 s).
update products set images = array['/media/img/sonic-electric-toothbrush-x3-hero.webp','/media/img/sonic-electric-toothbrush-x3-colours.webp',
  '/media/img/sonic-electric-toothbrush-x3-main.webp','/media/img/sonic-electric-toothbrush-x3-features.webp'] where slug = 'sonic-electric-toothbrush-x3';

-- 2 Jan 2027 (owner): Buy 2 = Rs 3,000 (price is now Rs 1,799, so bundle_save = 2 x 1799 - 3000 = 598)
update products set bundle_save = price * 2 - 3000 where slug = 'sonic-electric-toothbrush-x3';

-- 2 Jan 2027 (owner): two designed photos (box + 3 colours, family heads) first; owner's hero/colours put back
update products set images = array['/media/img/sonic-electric-toothbrush-x3-box.webp','/media/img/sonic-electric-toothbrush-x3-family.webp','/media/img/sonic-electric-toothbrush-x3-hero.webp','/media/img/sonic-electric-toothbrush-x3-colours.webp','/media/img/sonic-electric-toothbrush-x3-main.webp','/media/img/sonic-electric-toothbrush-x3-features.webp'], updated_at = now() where slug = 'sonic-electric-toothbrush-x3';

-- 2 Jan 2027 (owner): video deleted (videos = '{}', file removed from public/media/video)
update products set videos = '{}' where slug = 'sonic-electric-toothbrush-x3';

-- 2 Jan 2027 (owner: white bars): family photo made square (blurred fill), new file name
update products set images = array_replace(images, '/media/img/sonic-electric-toothbrush-x3-family.webp', '/media/img/sonic-electric-toothbrush-x3-family-sq.webp'), updated_at = now() where slug = 'sonic-electric-toothbrush-x3';
