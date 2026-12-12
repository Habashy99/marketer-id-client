
import { useState } from "react";
import {
    getPhotoUrl,
    PHOTO_FIELDS,
} from "../../helpers/coordinatorHelpers";

export default function CoordinatorPhotos({
    coordinator,
    compact = false,
}) {
    const [selectedPhoto, setSelectedPhoto] = useState(null);

    const photos = PHOTO_FIELDS
        .map((field) => {
            const value = coordinator?.[field.key];
            const url = getPhotoUrl(value);

            return {
                ...field,
                url,
            };
        })
        .filter((photo) => photo.url);

    if (photos.length === 0) {
        return (
            <span className="text-sm text-gray-400">
                لا توجد صور
            </span>
        );
    }

    return (
        <>
            <div className="flex flex-wrap gap-3">
                {photos.map((photo) => (
                    <button
                        key={photo.key}
                        type="button"
                        title={`عرض ${photo.label}`}
                        onClick={(event) => {
                            event.stopPropagation();
                            setSelectedPhoto(photo);
                        }}
                        className="flex items-center justify-center overflow-hidden rounded-lg border border-gray-300 bg-gray-50 p-1 transition hover:border-orange-500"
                    >
                        <img
                            src={photo.url}
                            alt={photo.label}
                            className={
                                compact
                                    ? "h-12 w-12 object-contain"
                                    : "h-28 w-28 object-contain"
                            }
                            loading="lazy"
                            onError={(event) => {
                                console.error(
                                    `Failed to load image: ${photo.label}`,
                                    photo.url
                                );

                                event.currentTarget.style.display = "none";
                            }}
                        />
                    </button>
                ))}
            </div>

            {selectedPhoto && (
                <div
                    className="fixed inset-0 z-100 flex items-center justify-center bg-black/80 p-4"
                    onClick={() => setSelectedPhoto(null)}
                >
                    <div
                        className="relative flex max-h-[90vh] max-w-[95vw] flex-col items-center rounded-lg bg-white p-3"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={() => setSelectedPhoto(null)}
                            className="absolute -right-3 -top-3 z-10 rounded-full bg-white px-3 py-1 text-xl font-bold text-black shadow"
                            aria-label="إغلاق الصورة"
                        >
                            ×
                        </button>

                        <img
                            src={selectedPhoto.url}
                            alt={selectedPhoto.label}
                            className="max-h-[80vh] max-w-full rounded-lg object-contain"
                        />

                        <p className="mt-2 text-center font-semibold">
                            {selectedPhoto.label}
                        </p>
                    </div>
                </div>
            )}
        </>
    );
}
