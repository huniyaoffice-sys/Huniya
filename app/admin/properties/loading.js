const COLUMN_COUNT = 9;
const ROW_COUNT = 10;

export default function Loading() {
  return (
    <div aria-label="Memuat daftar properti" className="animate-pulse" role="status">
      <div className="mb-6 h-24 rounded-2xl bg-white" />
      <div className="mb-5 h-16 rounded-2xl bg-white" />
      <div className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        <div className="overflow-x-auto">
          <table
            aria-hidden="true"
            className="w-full min-w-[1120px] border-collapse"
          >
            <thead>
              <tr className="bg-[#faf9f6]">
                {Array.from({ length: COLUMN_COUNT }, (_, index) => (
                  <th className="px-4 py-3" key={index}>
                    <span className="block h-3 rounded bg-[#eeece6]" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: ROW_COUNT }, (_, row) => (
                <tr className="border-t border-[#eeece6]" key={row}>
                  {Array.from({ length: COLUMN_COUNT }, (_, column) => (
                    <td className="px-4 py-4" key={column}>
                      <span className="block h-8 rounded-lg bg-[#f7f6f2]" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
