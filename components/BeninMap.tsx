import React from 'react';

interface BeninMapProps {
    cellData: { [key: string]: number };
}

const BeninMap: React.FC<BeninMapProps> = ({ cellData }) => {
    // The SVG path data for the map was incomplete in the provided file,
    // which causes a rendering error. This has been replaced with a placeholder.
    // To restore the map, please provide the complete and correct SVG path data for all departments.
    return (
        <div className="w-full h-64 bg-gray-200 flex items-center justify-center rounded-md border">
            <p className="text-gray-500 text-center text-sm p-4">
                Carte du Bénin non disponible.
                <br />
                (Les données de la carte sont actuellement incomplètes)
            </p>
        </div>
    );
};

export default BeninMap;