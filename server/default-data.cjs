function toLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
}

function buildSeedData() {
  return {
    services: [
      {
        id: 'luminous-layer-cut',
        name: 'Luminous Layer Cut',
        category: 'Hair',
        duration: 60,
        price: 55,
        blurb: 'Precision haircut, cleansing ritual, and a polished blow-dry finish.',
        result: 'Soft movement, fresh shape, and effortless shine.',
        defaultSpecialistId: 'amaya',
        isActive: true
      },
      {
        id: 'cashmere-blowout',
        name: 'Cashmere Blowout',
        category: 'Hair',
        duration: 45,
        price: 48,
        blurb: 'Volume-focused styling that leaves hair glossy, smooth, and camera ready.',
        result: 'A bouncy salon finish that lasts through the evening.',
        defaultSpecialistId: 'amaya',
        isActive: true
      },
      {
        id: 'glass-skin-facial',
        name: 'Glass Skin Facial',
        category: 'Skin',
        duration: 75,
        price: 82,
        blurb: 'Deep cleanse, exfoliation, massage, hydration layering, and LED glow therapy.',
        result: 'Bright, hydrated skin with a luminous glass-finish effect.',
        defaultSpecialistId: 'meera',
        isActive: true
      },
      {
        id: 'detox-back-facial',
        name: 'Detox Back Facial',
        category: 'Skin',
        duration: 60,
        price: 68,
        blurb: 'Clarifying cleanse and calming mask tailored for event-ready confidence.',
        result: 'Balanced skin, reduced congestion, and a smoother feel.',
        defaultSpecialistId: 'meera',
        isActive: true
      },
      {
        id: 'velvet-manicure',
        name: 'Velvet Manicure',
        category: 'Nails',
        duration: 50,
        price: 38,
        blurb: 'Cuticle detailing, hand massage, and a refined polish application.',
        result: 'Clean shaping and a velvet-soft finishing look.',
        defaultSpecialistId: 'talia',
        isActive: true
      },
      {
        id: 'bridal-preview',
        name: 'Bridal Preview Styling',
        category: 'Bridal',
        duration: 90,
        price: 120,
        blurb: 'Trial styling session for bridal hair and overall event beauty direction.',
        result: 'A confident wedding-day blueprint with polished finishing notes.',
        defaultSpecialistId: 'kiara',
        isActive: true
      }
    ],
    addOns: [
      {
        id: 'scalp-ritual',
        name: 'Scalp Renewal Massage',
        duration: 15,
        price: 18,
        description: 'Warm oil pressure ritual to release tension and prep the hair finish.'
      },
      {
        id: 'glow-mask',
        name: 'Glow Sheet Mask',
        duration: 10,
        price: 14,
        description: 'A hydration boost layered in before makeup, styling, or photos.'
      },
      {
        id: 'brow-design',
        name: 'Brow Design',
        duration: 20,
        price: 22,
        description: 'Shape, groom, and softly define the brow line for face framing.'
      },
      {
        id: 'gel-upgrade',
        name: 'Gel Polish Upgrade',
        duration: 15,
        price: 16,
        description: 'Mirror-shine gel finish for long-wear manicure appointments.'
      }
    ],
    specialists: [
      {
        id: 'amaya',
        name: 'Amaya Rose',
        role: 'Senior Hair Artist',
        focus: 'Layer cuts, polished blowouts, and soft-glam styling',
        shift: '10:00 AM - 7:00 PM',
        experience: '8 years',
        isAvailable: true,
        supportedServiceIds: ['luminous-layer-cut', 'cashmere-blowout', 'bridal-preview']
      },
      {
        id: 'meera',
        name: 'Meera Sol',
        role: 'Skin Ritualist',
        focus: 'Hydration facials, barrier support, and glow preparation',
        shift: '11:00 AM - 8:00 PM',
        experience: '6 years',
        isAvailable: true,
        supportedServiceIds: ['glass-skin-facial', 'detox-back-facial']
      },
      {
        id: 'talia',
        name: 'Talia Noor',
        role: 'Nail Designer',
        focus: 'Clean manicures, gel upgrades, and bridal hand detailing',
        shift: '9:00 AM - 6:00 PM',
        experience: '5 years',
        isAvailable: true,
        supportedServiceIds: ['velvet-manicure', 'bridal-preview']
      },
      {
        id: 'kiara',
        name: 'Kiara Vale',
        role: 'Beauty Director',
        focus: 'Bridal styling, finishing strategy, and full-look coordination',
        shift: '12:00 PM - 9:00 PM',
        experience: '10 years',
        isAvailable: true,
        supportedServiceIds: ['bridal-preview', 'glass-skin-facial', 'luminous-layer-cut']
      }
    ],
    timeSlots: [
      { label: '10:00 AM', note: 'Quiet opening', capacity: 4 },
      { label: '11:30 AM', note: 'Most booked', capacity: 5 },
      { label: '1:00 PM', note: 'Midday refresh', capacity: 4 },
      { label: '4:30 PM', note: 'After-work reset', capacity: 5 },
      { label: '7:00 PM', note: 'Evening glam', capacity: 3 }
    ],
    slotOverrides: [
      {
        date: formatDateOffset(2),
        time: '7:00 PM',
        isBlocked: true,
        note: 'Bridal suite reserved'
      }
    ],
    bookings: [
      {
        serviceId: 'glass-skin-facial',
        specialistId: 'meera',
        date: formatDateOffset(1),
        time: '11:30 AM',
        guestName: 'Rhea Malhotra',
        email: 'rhea@example.com',
        phone: '(555) 231-8744',
        notes: 'Pre-event glow prep',
        addOnIds: ['glow-mask']
      },
      {
        serviceId: 'luminous-layer-cut',
        specialistId: 'amaya',
        date: formatDateOffset(1),
        time: '4:30 PM',
        guestName: 'Dana Kim',
        email: 'dana@example.com',
        phone: '(555) 812-1455',
        notes: 'Shoulder-length trim and shape refresh',
        addOnIds: ['scalp-ritual'],
        status: 'checked-in',
        createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString()
      },
      {
        serviceId: 'bridal-preview',
        specialistId: 'kiara',
        date: formatDateOffset(3),
        time: '1:00 PM',
        guestName: 'Anika Shah',
        email: 'anika@example.com',
        phone: '(555) 440-2233',
        notes: 'Need veil-friendly styling ideas',
        addOnIds: ['brow-design'],
        createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString()
      }
    ]
  };
}

module.exports = {
  buildSeedData,
  formatDateOffset,
  toLocalDateString
};
