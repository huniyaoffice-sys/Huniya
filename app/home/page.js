import React from 'react'
import Navbar from '../component/navbar/nav'
import Filter from "../component/Filter/filter"

function page() {
return (
    <div className="flex h-screen min-h-0 w-full flex-col overflow-hidden text-black relative">
    
    <img src="/bg.png" className="absolute z-0 w-full"/>
    <div className="absolute z-10 inset-0 text-white pt-10">
    
            <div className="grid font-display justify-center text-center">
                <h1 className="flex shrink-0 text-5xl font-display justify-center">
            HUNIYA
        </h1>
        <div className='pt-10'>
        <p className="text-2xl">
            Find Your Home
        </p>
        <p className="text-2xl">
            A place that feels like home.
        </p>
        </div>

        </div>

        <Filter/>


    </div>

    </div>
)
}

export default page
