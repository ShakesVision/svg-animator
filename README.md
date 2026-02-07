# SVG Animator

**Paint reveal animations on your SVGs with intuitive gestures.**

![SVG Animator](https://img.shields.io/badge/Made%20with-JavaScript-f7df1e?style=flat-square&logo=javascript)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)

## What is SVG Animator?

SVG Animator is a web-based tool that lets you create beautiful fill/reveal animations for SVG elements. Instead of manually writing CSS animations, you simply **draw gestures** over your SVG shapes to define how they animate.

### Key Features

- **Gesture-based Animation**: Draw a stroke over any SVG element to define its fill animation direction
- **Direction Detection**: Your stroke direction becomes the animation direction (left→right, top→bottom, circular, etc.)
- **Multiple Elements**: Animate different elements with different directions and timings
- **Live Preview**: See your animations play in real-time
- **Code Export**: Get complete HTML/CSS code with clip-path animations
- **Customizable**: Adjust duration, easing, and timing for each animation

## How It Works

1. **Upload** an SVG file with shapes (circles, rectangles, paths, etc.)
2. **Draw** a gesture over an element to assign an animation:
   - Draw `→` for left-to-right fill
   - Draw `↓` for top-to-bottom fill
   - Draw `↻` (circular motion) for radial reveal
3. **Preview** your animation with the play button
4. **Export** the complete HTML/CSS code package

## Animation Directions

| Gesture | Result |
|---------|--------|
| Draw left → right | Element fills from left to right |
| Draw right → left | Element fills from right to left |
| Draw top → bottom | Element fills from top to bottom |
| Draw bottom → top | Element fills from bottom to top |
| Draw circular | Element reveals with expanding circle |

## Technical Details

- **Pure JavaScript**: No frameworks required
- **CSS Animations**: Uses `clip-path` with animated rectangles/circles
- **SVG Parsing**: Automatically detects animatable elements
- **ViewBox Aware**: Properly maps screen coordinates to SVG units

## Getting Started

### Run Locally

```bash
# Clone the repository
git clone https://github.com/ArdentChimera/svg-animator.git
cd svg-animator

# Start a local server (any of these work)
npx http-server -p 3000
# or
python -m http.server 3000
# or
php -S localhost:3000
```

Then open http://localhost:3000 in your browser.

### Try the Sample

The repository includes a `sample.svg` with various shapes to test the animator.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Space` + drag | Pan the canvas |
| `Ctrl+Z` | Undo last animation |
| `Escape` | Close export modal |

## Browser Support

Works in all modern browsers that support:
- CSS `clip-path`
- SVG manipulation
- CSS animations

## Author

**Shakeeb Ahmad**

- Website: [shakeeb.in](https://shakeeb.in)
- Play Store: [Sarbakaf Group](https://play.google.com/store/apps/dev?id=8917194327395382081&hl=en_IN)

## License

MIT License - feel free to use this in your projects!

---

Made with ❤️ for the creative developer community

