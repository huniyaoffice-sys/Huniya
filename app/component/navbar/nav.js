import React from 'react'

function Nav() {
return (
    <nav aria-label="Main navigation" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">
        <div className="pointer-events-auto bg-black/20 backdrop-blur-3xl text-white h-15 w-full rounded-full flex justify-between items-center px-5 text-2xl gap-5">
            <button className="hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500">
                Compare
            </button>
        </div>

    </nav>
)
}

export default Nav
