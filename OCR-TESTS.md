# OCR test log

Expected values for each demo printout in `scripts/quotation`, in pitch order. A scan passes when every item amount and the total match exactly. Descriptions may keep minor spelling errors.

| # | Printout | Workshop | Vehicle | Item | Amount | Total | Warranty | Expected verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `scenario-2-within-market-reference.txt` | Maju Jaya Auto Servis | 2010 Perodua Myvi 1.3 Auto | Rear absorber APM (New, 1 pair) + installation | RM240.00 | RM240.00 | 6 bulan alat ganti & upah / 6 months parts & workmanship. | Within Normal Range (`bm_sa_g1_g2_rear_bundled`) |
| 2 | `scenario-1-high-price-outlier.txt` | Maju Jaya Auto Servis | 2014 Perodua Myvi Lagi Best 1.3 Auto | Tukar engine mounting 1 set + upah | RM950.00 | RM950.00 | none | Above Normal Range (`bm_em_g2_bundled_genuine`) |
| 3 | `scenario-3-cannot-benchmark.txt` | Maju Jaya Auto Servis | 2015 Perodua Myvi Icon 1.5 SE | Repair bawah depan bunyi + barang + upah | RM850.00 | RM850.00 | none | Cannot Benchmark Yet (repair not identified) |

The target is at least 4 of 5 rehearsal scans per printout returning every amount and the total exactly.

## Automated check, 2026-12-09

Input type: screenshot of the printout text rendered at 20 px monospace and uploaded with **Choose photo**. Device: desktop Google Chrome, local server. This is not the demo phone.

| Printout | Fields read | Amounts and total exact | Verdict shown | OCR time |
| --- | --- | --- | --- | --- |
| 1 | all, none marked unclear | yes | Within Normal Range | 2.4 s |
| 2 | all, none marked unclear | yes | Above Normal Range | 1.8 s |
| 3 | all, none marked unclear | yes | Cannot Benchmark Yet | 1.8 s |

A synthetic phone-style photo of printout 2 (4032 x 3024 JPEG, rotated, in perspective, uneven light, slight blur) also read the amount and total exactly in 2.3 s. OCR read the "+" in the description as "t", which the Verify step lets the driver fix.

A blurred, rotated, low-contrast image left the workshop and total blank and marked unclear. A blank image offered **Try again** and **Retake or replace photo**.

## Rehearsal on the demo phone

Fill in on the hosted preview with the actual phone and printout.

| Printout | Scan | Device | Browser | Input type (printout photo or screenshot) | Amounts and total exact | Verdict shown |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | | | | | |
| 1 | 2 | | | | | |
| 1 | 3 | | | | | |
| 1 | 4 | | | | | |
| 1 | 5 | | | | | |
| 2 | 1 | | | | | |
| 2 | 2 | | | | | |
| 2 | 3 | | | | | |
| 2 | 4 | | | | | |
| 2 | 5 | | | | | |
| 3 | 1 | | | | | |
| 3 | 2 | | | | | |
| 3 | 3 | | | | | |
| 3 | 4 | | | | | |
| 3 | 5 | | | | | |

Input type chosen for the pitch: _to be decided_
