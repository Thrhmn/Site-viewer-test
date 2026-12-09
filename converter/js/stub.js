// IFC conversion never uses textures. xeokit-convert imports these loaders.gl names, so we provide inert stand-ins.
const no = () => { throw new Error('Texture processing is not supported in this converter.'); };
export const encode = no, load = no;
export class KTX2BasisWriter {}
export class ImageLoader {}
