import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import SanityImage from "@/components/sanity-image";

const { mockProcessImageData } = vi.hoisted(() => ({
  mockProcessImageData: vi.fn(),
}));

// The real sanity-image library renders here; only the Sanity data is faked.
vi.mock("@redshirt-sports/sanity/image", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@redshirt-sports/sanity/image")>();
  return { ...actual, processImageData: mockProcessImageData };
});

const caption = "No. 8 North Dakota visits No. 4 Youngstown State";

function serverHtmlImages(preview?: string) {
  mockProcessImageData.mockReturnValue({
    id: "image-abc123-1920x1080-jpg",
    alt: caption,
    width: 1920,
    height: 1080,
    ...(preview ? { preview } : {}),
  });
  const html = renderToString(
    <SanityImage image={{ asset: { _ref: "image-abc123-1920x1080-jpg" } }} />,
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  return [...doc.querySelectorAll("img")];
}

describe("SanityImage in server HTML", () => {
  it("renders one visible image with the blur preview as its background", () => {
    const images = serverHtmlImages("data:image/jpeg;base64,AAA");

    // The real image must paint without JS: no hidden 10px copy waiting for
    // React's onLoad, which held back LCP until hydration.
    expect(images).toHaveLength(1);
    const image = images[0]!;
    expect(image).toHaveAttribute("alt", caption);
    expect(image).not.toHaveAttribute("data-lqip-src");
    expect(image.style.opacity).toBe("");
    expect(image.style.width).toBe("");
    expect(image.style.backgroundImage).toContain("data:image/jpeg;base64,AAA");
  });

  it("drops the blur once the image loads and still calls the caller's onLoad", () => {
    mockProcessImageData.mockReturnValue({
      id: "image-abc123-1920x1080-jpg",
      alt: caption,
      width: 1920,
      height: 1080,
      preview: "data:image/jpeg;base64,AAA",
    });
    const onLoad = vi.fn();
    render(
      <SanityImage
        image={{ asset: { _ref: "image-abc123-1920x1080-jpg" } }}
        onLoad={onLoad}
      />,
    );
    const image = screen.getByAltText(caption);
    expect(image.style.backgroundImage).toContain("data:image/jpeg");

    fireEvent.load(image);

    expect(image.style.backgroundImage).toBe("");
    expect(onLoad).toHaveBeenCalledOnce();
  });

  it("drops the blur for an image that loaded before hydration", () => {
    mockProcessImageData.mockReturnValue({
      id: "image-abc123-1920x1080-jpg",
      alt: caption,
      width: 1920,
      height: 1080,
      preview: "data:image/jpeg;base64,AAA",
    });
    const proto = HTMLImageElement.prototype;
    const complete = vi.spyOn(proto, "complete", "get").mockReturnValue(true);
    const natural = vi
      .spyOn(proto, "naturalWidth", "get")
      .mockReturnValue(1920);

    render(
      <SanityImage image={{ asset: { _ref: "image-abc123-1920x1080-jpg" } }} />,
    );

    expect(screen.getByAltText(caption).style.backgroundImage).toBe("");
    complete.mockRestore();
    natural.mockRestore();
  });

  it("keeps sizes on a priority image so the browser picks the right width", () => {
    mockProcessImageData.mockReturnValue({
      id: "image-abc123-1920x1080-jpg",
      alt: caption,
      width: 1920,
      height: 1080,
    });
    const html = renderToString(
      <SanityImage
        image={{ asset: { _ref: "image-abc123-1920x1080-jpg" } }}
        width={1200}
        height={600}
        priority
        sizes="(max-width: 1024px) 100vw, 66vw"
      />,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");

    expect(doc.querySelector("img")).toHaveAttribute(
      "sizes",
      "(max-width: 1024px) 100vw, 66vw",
    );
  });

  it("keeps the alt on images without a placeholder", () => {
    const images = serverHtmlImages();

    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute("alt", caption);
  });
});
