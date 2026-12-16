# MEMSPlus gyro units: saved copies of the maker's product pages

The Hito firmware has an unused gyro driver (`iElement/src/mpls_gyro.cpp`, `iElement/imu/mpls_gyro.h`) written for two
units from Suzhou MEMSPlus Sensing Technology (苏州曼普拉斯传感科技有限公司). The maker publishes no data sheet for
either unit: its download page lists documents for its QR reader and tape sensors only. These product pages are the
only specification found, so they are copied here in case the site goes away.

Retrieved on 2026-12-14.

| File | What it is | From |
|---|---|---|
| `mpi204_product_page.html` | Product page for the single-axis unit, MPI204A / MPI204C | <http://www.memsplus.com/ProductsShow.asp?ProBid=18> |
| `mpi204_photo.png` | Product photo from that page | Same page |
| `mpi204c_photo_housing_label.png` | Product photo from that page. The housing is marked "MP1204C". | Same page |
| `mpi625c_product_page.html` | Product page for the six-axis unit, MPI625C | <http://www.memsplus.com/ProductsShow.asp?ProBid=19> |
| `mpi625c_spec_table.png` | The specification table on that page, which is an image | Same page |
| `mpi625c_photo.png` | Product photo from that page | Same page |

The HTML files are the pages as served. Their images and styles point at the maker's site, so open the PNG files
here for the pictures.

## MPI204A / MPI204C, single axis

Translated from the page. The page prints the three figures marked * without a degree sign ("< 25 /hr"); they are
read here as degrees.

| Item | Value |
|---|---|
| What it is | A 32-bit microcontroller, an accelerometer and a single-axis industrial gyro, with the maker's own fusion algorithm. It outputs a heading angle in the horizontal plane. |
| Noise * | Under 0.1°/s |
| Bias drift * | Under 25°/h |
| Input range * | Under 400°/s |
| Supply | 24 V DC |
| Current | At most 40 mA |
| Interface | RS232, RS485 and CANopen on the MPI204C; a custom CAN protocol on the MPI204A |
| Uses the maker lists | Industrial and service robots, movement monitoring of equipment, heading correction for QR-code AGV navigation, accurate AGV turning |

## MPI625C, six axis

Transcribed from `mpi625c_spec_table.png`, which is in English.

| Group | Item | Value |
|---|---|---|
| Accelerometer | Input range | ±5 g |
| Accelerometer | Initial bias error | 3 mg |
| Accelerometer | Bias stability | 14 µg |
| Gyro | Input range | ±400°/s |
| Gyro | Initial bias error | Under 0.2°/s |
| Gyro | Bias stability | Under 6°/h |
| Gyro | Nonlinearity | Under 0.05% of full scale |
| Gyro | Angular random walk | "<0.2 °/hr" as printed |
| Gyro | Bandwidth | 200 Hz |
| Attitude angle | Range | Roll ±180°, pitch ±90°, yaw ±180° |
| Attitude angle | Resolution | 0.1° |
| Attitude angle | Dynamic accuracy | Under 0.3° |
| Attitude angle | Static accuracy | Under 0.1° |
| Attitude angle | Yaw drift | Under 20°/h |
| Absolute maximum | Temperature range | −40 °C to 85 °C |
| Absolute maximum | Acceleration or shock (half-sine, 0.5 ms) | Under 1000 g |
| Absolute maximum | Current | Under 45 mA |

From the page text: RS485 and CAN interfaces, 12 to 30 V supply, calibrated over the full temperature range.

## Not known

- Whether either unit is fitted to a Hito AGV. The firmware creates no gyro object.
- The CAN message layout. The maker's pages do not give it; the only description is the driver itself.
