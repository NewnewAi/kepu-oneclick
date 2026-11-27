import React from 'react';
import {Composition, staticFile} from 'remotion';
import {Explainer, Timeline} from './Explainer';

/** 引擎只有一个合成：读 public/timeline.json，画面全部由它驱动。 */
export const Root: React.FC = () => (
  <Composition
    id="Explainer"
    component={Explainer}
    defaultProps={{tl: null as Timeline | null}}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={300}
    calculateMetadata={async ({props}) => {
      const tl: Timeline = props.tl ?? (await fetch(staticFile('timeline.json')).then((r) => r.json()));
      return {props: {tl}, durationInFrames: tl.durationInFrames, fps: tl.fps, width: tl.width, height: tl.height};
    }}
  />
);
