import { useRef } from 'react';
import { PrintableInvoiceCard } from '../components/common/PrintableInvoiceCard';
import { downloadInvoicePdf } from '../utils/invoicePdf';

const sampleBooking = {
  id: 'bk-1792230668610',
  customerName: 'Vishaal Thennarasu',
  customerPhone: '+91 7305260551',
  customerEmail: 'veeeeshaaaal@gmail.com',
  dealerPhone: '+91 7305260551',
  dealerEmail: 'veeeeshaaaal@gmail.com',
  car: {
    manufacturer: 'Hyundai',
    model: 'Venue',
    rcNumber: 'TN 01 AW 8472',
    vehicleType: 'Car',
    fuelType: 'Electric',
    transmission: 'Automatic',
    seats: 5,
    year: 2024,
    dealerName: 'After Brakes',
    dealerAddress: 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
    dealerPhone: '+91 7305260551',
    dealerEmail: 'veeeeshaaaal@gmail.com',
    depositAmount: 5000,
  },
  startDate: '2026-10-12',
  endDate: '2026-10-20',
  startTime: '10:30 AM',
  endTime: '05:00 PM',
  durationDays: 8,
  hasDelivery: true,
  deliveryLocation: {
    address: 'Guduvancheri, Guduvancheri - Madambakkam Road, Guduvancheri, Tamil Nadu 603202'
  },
  pickupLocation: {
    address: 'Orathur, Kundrathur, Chennai, Tamil Nadu 600069'
  },
  estimatedTotal: 56350,
  deliveryFee: 350,
  depositAmount: 5000,
};

export default function InvoicePreview() {
  const invoiceRef = useRef<HTMLDivElement>(null);

  const handleDownload = () => {
    if (invoiceRef.current) {
      downloadInvoicePdf(invoiceRef.current, 'AfterBrakes_Invoice_AB2230668610.pdf');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-8 flex flex-col items-center">
      <div className="mb-6 flex items-center gap-4">
        <h1 className="text-xl font-bold text-gray-800">Invoice Bill Preview (A4 White Clean Minimalist)</h1>
        <button
          onClick={handleDownload}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow cursor-pointer transition-colors"
        >
          Download PDF
        </button>
      </div>

      <div className="shadow-2xl rounded-xl overflow-hidden bg-white">
        <PrintableInvoiceCard ref={invoiceRef} booking={sampleBooking} />
      </div>
    </div>
  );
}
