// Public "delete your account" page for the Google Play account-deletion requirement.
// Linked from the Play Console for all four apps: /delete-account
const SUPPORT_EMAIL = "care.swaadexpress@gmail.com"

const APPS = [
  {
    name: "SwaadExpress (customer app)",
    steps: ["Open the app and log in", "Tap Profile", "Tap Delete Account and confirm"],
  },
  {
    name: "SwaadExpress Restaurant",
    steps: ["Open the app and log in", "Open the Explore tab and tap your profile", "Tap Delete Restaurant and confirm"],
  },
  {
    name: "SwaadExpress Delivery",
    steps: ["Open the app and log in", "Tap Profile", "Tap Delete Account and confirm"],
  },
  {
    name: "SwaadExpress Seller",
    steps: ["Open the app and log in as the shop owner", "Open Shop and scroll to Delete account", "Tap Delete account, enter your password and confirm"],
  },
]

export default function DeleteAccountPage() {
  return (
    <div className="min-h-screen bg-white text-gray-800">
      <div className="max-w-2xl mx-auto px-5 py-10">
        <h1 className="text-2xl font-bold text-gray-900">Delete your SwaadExpress account</h1>
        <p className="mt-3 text-gray-600">
          You can delete your SwaadExpress account and its data at any time, from inside the app or by email.
          This applies to the SwaadExpress customer, Restaurant, Delivery and Seller apps.
        </p>

        <h2 className="mt-8 text-lg font-semibold text-gray-900">Delete from the app</h2>
        <div className="mt-3 space-y-4">
          {APPS.map((app) => (
            <div key={app.name} className="rounded-xl border border-gray-200 p-4">
              <p className="font-medium text-gray-900">{app.name}</p>
              <ol className="mt-2 list-decimal list-inside text-gray-600 space-y-1">
                {app.steps.map((s) => <li key={s}>{s}</li>)}
              </ol>
            </div>
          ))}
        </div>

        <h2 className="mt-8 text-lg font-semibold text-gray-900">Delete by email</h2>
        <p className="mt-2 text-gray-600">
          Email{" "}
          <a className="text-amber-700 underline" href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`}>
            {SUPPORT_EMAIL}
          </a>{" "}
          from any address with the subject "Delete my account". Include the mobile number registered on
          your account and which app it is (customer, Restaurant, Delivery or Seller). We will confirm by phone or
          SMS and delete the account within 7 working days.
        </p>

        <h2 className="mt-8 text-lg font-semibold text-gray-900">What is deleted and what is kept</h2>
        <ul className="mt-2 list-disc list-inside text-gray-600 space-y-1">
          <li>Deleted: your profile, saved addresses, photos, uploaded documents, bank details, support tickets and notification tokens.</li>
          <li>Anonymised: past orders and payments stay in our accounts, but your name, phone and email are removed from them.</li>
          <li>Shops: running orders, open returns and the return period of recent orders must be over first. Earned money is still paid out, so the payout records keep the bank details it was sent to.</li>
          <li>Kept: a deletion record (name, phone number, number and value of orders, any pending refund or balance) so that refunds, payouts and tax audits can still be settled, for as long as Indian tax and accounting law requires.</li>
        </ul>

        <p className="mt-10 text-sm text-gray-400">SwaadExpress · Pachpadra, Balotra, Rajasthan · {SUPPORT_EMAIL}</p>
      </div>
    </div>
  )
}
