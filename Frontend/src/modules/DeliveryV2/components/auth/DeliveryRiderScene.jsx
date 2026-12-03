// Delivery login hero: cartoon SwaadExpress rider (art based on "Food Courier" by Wildan Syakir, LottieFiles).
export default function DeliveryRiderScene({ className = "" }) {
  return (
    <div className={`w-full flex justify-center ${className}`}>
      <img
        src="/delivery-rider-swaadexpress.png"
        alt="SwaadExpress delivery rider"
        draggable={false}
        className="w-[64%] max-w-[260px] h-auto select-none"
      />
    </div>
  )
}
