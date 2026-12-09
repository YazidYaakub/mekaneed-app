// The three demo printouts in scripts/quotation, in pitch order: fair, flagged, known gap.
export const samples = [
  {
    id: 'scenario-2',
    title: 'Fair quotation',
    summary: 'Rear absorbers, RM240, warranty stated',
    fields: {
      workshopName: 'Maju Jaya Auto Servis',
      vehicleText: '2010 Perodua Myvi 1.3 Auto',
      lineItems: [{ description: 'Rear absorber APM (New, 1 pair) + installation', amountSen: 24000 }],
      quotedTotalSen: 24000,
      warranty: '6 bulan alat ganti & upah / 6 months parts & workmanship.',
    },
  },
  {
    id: 'scenario-1',
    title: 'High price',
    summary: 'Engine mounting, RM950, vague lump sum',
    fields: {
      workshopName: 'Maju Jaya Auto Servis',
      vehicleText: '2014 Perodua Myvi Lagi Best 1.3 Auto',
      lineItems: [{ description: 'Tukar engine mounting 1 set + upah', amountSen: 95000 }],
      quotedTotalSen: 95000,
      warranty: '',
    },
  },
  {
    id: 'scenario-3',
    title: 'Known gap',
    summary: 'Unclear repair, RM850, cannot be benchmarked yet',
    fields: {
      workshopName: 'Maju Jaya Auto Servis',
      vehicleText: '2015 Perodua Myvi Icon 1.5 SE',
      lineItems: [{ description: 'Repair bawah depan bunyi + barang + upah', amountSen: 85000 }],
      quotedTotalSen: 85000,
      warranty: '',
    },
  },
]
