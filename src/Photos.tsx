import { useEffect, useRef, useState } from "react";
import { checkSize, dimensions } from "./dimensions";
import { downloadText } from "./review";
type Photo = { image: ImageBitmap; id: number };
type Decision = "Keep" | "Review";
function Preview({ photo }: { photo: Photo }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const ratio = Math.min(480 / photo.image.width, 330 / photo.image.height);
    const w = ratio * photo.image.width,
      h = ratio * photo.image.height;
    ctx.clearRect(0, 0, 480, 330);
    ctx.drawImage(photo.image, (480 - w) / 2, (330 - h) / 2, w, h);
  }, [photo]);
  return (
    <canvas
      role="img"
      aria-label={"Photo " + photo.id}
      ref={ref}
      width={480}
      height={330}
    />
  );
}
export function Photos({ leave }: { leave: () => void }) {
  const [rows, load] = useState<Photo[]>([]);
  const [busy, wait] = useState(false);
  const [error, tell] = useState("");
  const [marks, mark] = useState<Record<number, Decision>>({});
  const [held, hold] = useState(false);
  const [filter, choose] = useState("All");
  const [index, move] = useState(0);
  const serial = useRef(0);
  const images = useRef<Photo[]>([]);
  function release() {
    serial.current++;
    for (const r of images.current) r.image.close();
    images.current = [];
  }
  useEffect(() => release, []);
  async function read(files: File[]) {
    if (
      files.length > 24 ||
      files.some((f) => f.size > 10 * 1024 * 1024) ||
      files.reduce((n, f) => n + f.size, 0) > 60 * 1024 * 1024
    ) {
      tell("Choose up to 24 images, at most 10 MB each and 60 MB total.");
      return;
    }
    release();
    wait(true);
    tell("");
    const id = serial.current;
    try {
      for (const file of files) {
        const [w, h] = dimensions(await file.slice(0, 262144).arrayBuffer());
        checkSize(w, h);
        if (serial.current !== id) return;
        const image = await createImageBitmap(file, {
          resizeWidth: Math.max(
            1,
            Math.round(w * Math.min(1, 840 / Math.max(w, h))),
          ),
        });
        if (serial.current !== id) {
          image.close();
          return;
        }
        if (image.width * image.height > 1000000) {
          image.close();
          throw Error();
        }
        images.current.push({ image, id: images.current.length + 1 });
      }
      load([...images.current]);
    } catch {
      if (serial.current === id) {
        release();
        wait(false);
        tell(
          "Could not safely preview this selection. Choose smaller JPEG or PNG images up to 25 megapixels.",
        );
      }
    } finally {
      if (serial.current === id) wait(false);
    }
  }
  const kept = rows.filter((r) => held || marks[r.id] === "Keep").length;
  const visible = rows.filter(
    (r) => filter === "All" || filter === (held ? "Keep" : marks[r.id]),
  );
  const last = Math.max(0, Math.ceil(visible.length / 6) - 1),
    page = Math.min(index, last);
  return (
    <section className="library enter">
      <div className="line">
        <small>PRIVATE PHOTO REVIEW</small>
        <button
          onClick={() => {
            if (
              !rows.length ||
              confirm(
                "Close previews and clear all photo labels? Original files stay unchanged.",
              )
            )
              leave();
          }}
        >
          Leave photos
        </button>
      </div>
      <h1>Review an album</h1>
      <p>
        Choose your own JPEG or PNG files from one album. Local previews and
        labels disappear when you leave this tool or lock. No uploads, face
        recognition or changes to your originals.
      </p>
      {!rows.length ? (
        <div className="panel">
          {busy ? (
            <button
              onClick={() => {
                release();
                wait(false);
              }}
            >
              Cancel previews
            </button>
          ) : (
            <label className="primary upload">
              Select photos
              <input
                aria-label="Select photos"
                type="file"
                accept="image/png,image/jpeg"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length)
                    void read(Array.from(e.target.files));
                  e.target.value = "";
                }}
              />
            </label>
          )}
          <p>Up to 24 images · 10 MB per file · 60 MB total</p>
          <div role="alert">{error}</div>
        </div>
      ) : (
        <>
          <div className="line">
            <strong>
              {kept} of {rows.length} protected
            </strong>
            <button
              onClick={() => {
                hold(!held);
                choose("All");
                move(0);
              }}
            >
              {held ? "Release album rule" : "Keep entire album"}
            </button>
            <select
              aria-label="Photo filter"
              value={filter}
              onChange={(e) => {
                choose(e.target.value);
                move(0);
              }}
            >
              <option>All</option>
              <option>Keep</option>
              <option>Review</option>
            </select>
          </div>
          <p>
            {held
              ? "The album rule overrides individual decisions until released."
              : kept
                ? "The album contains protected images. Review only individual photos."
                : "Choose Keep to protect individual photos."}
          </p>
          <div className="photos">
            {visible.slice(page * 6, page * 6 + 6).map((photo) => (
              <div key={photo.id}>
                <Preview photo={photo} />
                <div className="line">
                  <strong>#{photo.id}</strong>
                  {held ? (
                    <span>Album kept</span>
                  ) : marks[photo.id] ? (
                    <button
                      onClick={() => {
                        const copy = { ...marks };
                        delete copy[photo.id];
                        mark(copy);
                      }}
                    >
                      Undo {marks[photo.id]}
                    </button>
                  ) : (
                    <>
                      {(["Keep", "Review"] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => mark({ ...marks, [photo.id]: m })}
                        >
                          {m}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!visible.length && <p>No photos here.</p>}
          <div className="line">
            <button disabled={!page} onClick={() => move(page - 1)}>
              Previous
            </button>
            <button disabled={page === last} onClick={() => move(page + 1)}>
              Next
            </button>
            <button
              onClick={() =>
                downloadText(
                  JSON.stringify(
                    {
                      source: "Local selection order only",
                      photos: rows.map((r) => ({
                        position: r.id,
                        decision: held ? "Keep" : (marks[r.id] ?? "Undecided"),
                      })),
                    },
                    null,
                    2,
                  ),
                  "photo-decisions.json",
                  "application/json",
                )
              }
            >
              Report without photos
            </button>
          </div>
        </>
      )}
    </section>
  );
}
